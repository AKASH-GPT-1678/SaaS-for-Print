package com.akashgpt.saasprint.service;

import com.akashgpt.saasprint.exception.ResourceNotFoundException;
import com.akashgpt.saasprint.model.db.*;
import com.akashgpt.saasprint.model.response.JobResponse;
import com.akashgpt.saasprint.repository.*;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class JobService {
    private final PrintJobRepo jobs;
    private final UserRepo users;
    private final CurrentShop currentShop;
    private final SimpMessagingTemplate messaging;
    public JobService(PrintJobRepo jobs, UserRepo users, CurrentShop currentShop, SimpMessagingTemplate messaging) {
        this.jobs = jobs; this.users = users; this.currentShop = currentShop; this.messaging = messaging;
    }
    @Transactional
    public PrintJob create(UUID receiverId, int count) {
        User owner = users.findByIdForUpdate(receiverId)
            .orElseThrow(() -> new ResourceNotFoundException("Shop not found"));
        long sequence = owner.getCollectionSequence() == null ? 1 : owner.getCollectionSequence() + 1;
        owner.setCollectionSequence(sequence);
        users.save(owner);
        PrintJob job = new PrintJob();
        job.setOwner(owner);
        job.setCollectionCode("P" + String.format("%4s", Long.toString(sequence, 36).toUpperCase(Locale.ROOT)).replace(' ', '0'));
        job.setFileCount(count);
        return jobs.saveAndFlush(job);
    }
    @Transactional(readOnly = true)
    public List<JobResponse> list() {
        return jobs.findTop100ByOwner_IdOrderByCreatedAtDesc(currentShop.get().getId()).stream().map(JobResponse::from).toList();
    }
    @Transactional
    public JobResponse update(UUID id, JobStatus status) {
        if (status == null) throw new IllegalArgumentException("Choose a job status");
        User owner = currentShop.get();
        PrintJob job = jobs.findByIdAndOwner_Id(id, owner.getId())
            .orElseThrow(() -> new ResourceNotFoundException("Job not found"));
        job.setStatus(status);
        JobResponse result = JobResponse.from(jobs.saveAndFlush(job));
        messaging.convertAndSend("/topic/user/" + owner.getId(), (Object) Map.of("type", "JOB_STATUS", "job", result));
        return result;
    }
}
