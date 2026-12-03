package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.model.db.JobStatus;
import com.akashgpt.saasprint.model.response.JobResponse;
import com.akashgpt.saasprint.service.JobService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/jobs")
public class JobController {
    private final JobService jobs;
    public JobController(JobService jobs) { this.jobs = jobs; }
    public record StatusRequest(@NotNull JobStatus status) {}
    @GetMapping public List<JobResponse> list() { return jobs.list(); }
    @PatchMapping("/{id}/status") public JobResponse update(@PathVariable UUID id, @Valid @RequestBody StatusRequest request) {
        return jobs.update(id, request.status());
    }
}
