package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.exception.ResourceNotFoundException;
import com.akashgpt.saasprint.model.request.FileNotification;
import com.akashgpt.saasprint.model.response.ApiError;
import com.akashgpt.saasprint.service.FileUploadService;
import com.akashgpt.saasprint.service.JobService;
import com.akashgpt.saasprint.service.PublicUploadService;
import com.akashgpt.saasprint.model.response.JobResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/docs")
@Tag(name = "Document Delivery", description = "Public customer document uploads to print shops")
public class FileController {

    private final SimpMessagingTemplate messagingTemplate;
    private final FileUploadService fileUploadService;
    private final SimpUserRegistry userRegistry;
    private final JobService jobs;
    private final PublicUploadService uploads;
    private final com.akashgpt.saasprint.repository.UserRepo users;

    public FileController(
            SimpMessagingTemplate messagingTemplate,
            FileUploadService fileUploadService,
            SimpUserRegistry userRegistry,
            JobService jobs,
            PublicUploadService uploads,
            com.akashgpt.saasprint.repository.UserRepo users
    ) {
        this.messagingTemplate = messagingTemplate;
        this.fileUploadService = fileUploadService;
        this.userRegistry = userRegistry;
        this.jobs = jobs;
        this.uploads = uploads;
        this.users = users;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Send a customer document",
            description = "Relays an allowed document to the connected shop inbox without storing it.")
    @ApiResponses({
            @ApiResponse(responseCode = "202", description = "Document relayed to the shop"),
            @ApiResponse(responseCode = "400", description = "Missing or unsupported document",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "404", description = "Receiving shop not found",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "413", description = "Upload exceeds the configured size limit",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "503", description = "Receiving shop is offline",
                    content = @Content(schema = @Schema(implementation = ApiError.class)))
    })
    public ResponseEntity<JobResponse> uploadFile(
            @Parameter(description = "Document to send to the shop", required = true,
                    schema = @Schema(type = "string", format = "binary"))
            @RequestPart("file") MultipartFile[] files,
            @Parameter(description = "Receiving shop account ID", required = true,
                    example = "3f54dcb8-5119-4b93-a88f-3a3b8040bcc7")
            @RequestParam("receiverId") UUID receiverId,
            @RequestParam("qrId") UUID qrId,
            @Parameter(description = "Optional note from the customer, up to 300 characters")
            @RequestParam(value = "note", required = false) String note) {

        String trimmedNote = note == null ? "" : note.strip();
        if (trimmedNote.length() > 300) {
            throw new IllegalArgumentException("Note must be 300 characters or fewer");
        }

        var destination = uploads.resolve(qrId);
        if (!destination.receiverId().equals(receiverId)) {
            throw new ResourceNotFoundException("Shop not found");
        }
        if (files == null || files.length == 0 || files.length > 20)
            throw new IllegalArgumentException("Choose between 1 and 20 files");
        long total = 0;
        for (MultipartFile file : files) {
            fileUploadService.validateDocument(file);
            if (file.getSize() > 10 * 1024 * 1024) throw new IllegalArgumentException("Each file must be 10 MB or smaller");
            total += file.getSize();
        }
        if (total > 20 * 1024 * 1024) throw new IllegalArgumentException("Send up to 20 MB at a time");

        var shopSession = userRegistry.getUser(receiverId.toString());
        boolean subscribed = shopSession != null
                && shopSession.getPrincipal() instanceof com.akashgpt.saasprint.config.WebSocketConfig.ShopSession principal
                && principal.isCurrent(users.findById(receiverId).orElse(null))
                && shopSession.getSessions().stream()
                .flatMap(session -> session.getSubscriptions().stream())
                .anyMatch(subscription -> ("/topic/user/" + receiverId).equals(subscription.getDestination()));
        if (!subscribed) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "The print shop is offline. Please try again shortly.");
        }

        // Read the complete batch before creating a job or sending any of its files.
        var contents = new java.util.ArrayList<byte[]>();
        for (MultipartFile file : files) contents.add(fileUploadService.readDocument(file));
        var job = jobs.create(receiverId, files.length);
        for (int index = 0; index < files.length; index++) {
            MultipartFile file = files[index];
            FileNotification notification = new FileNotification();
            notification.setDocumentId(UUID.randomUUID());
            notification.setJobId(job.getId());
            notification.setCollectionCode(job.getCollectionCode());
            notification.setStatus(job.getStatus());
            notification.setFileCount(job.getFileCount());
            notification.setCreatedAt(job.getCreatedAt());
            notification.setReceiverId(receiverId);
            notification.setFileName(file.getOriginalFilename());
            notification.setContentType(file.getContentType() == null
                    ? MediaType.APPLICATION_OCTET_STREAM_VALUE : file.getContentType());
            notification.setFileSize(file.getSize());
            notification.setFileData(contents.get(index));
            notification.setNote(trimmedNote.isEmpty() ? null : trimmedNote);

            messagingTemplate.convertAndSend(
                    "/topic/user/" + receiverId,
                    notification);
        }

        return ResponseEntity.accepted().body(JobResponse.from(job));
    }
}
