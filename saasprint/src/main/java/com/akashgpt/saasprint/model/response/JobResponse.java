package com.akashgpt.saasprint.model.response;

import com.akashgpt.saasprint.model.db.*;
import java.time.Instant;
import java.util.UUID;

public record JobResponse(UUID id, String collectionCode, JobStatus status, int fileCount, Instant createdAt) {
    public static JobResponse from(PrintJob job) {
        return new JobResponse(job.getId(), job.getCollectionCode(), job.getStatus(), job.getFileCount(), job.getCreatedAt());
    }
}
