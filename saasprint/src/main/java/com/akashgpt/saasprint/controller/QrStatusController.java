package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.impl.QRServiceImpl;
import com.akashgpt.saasprint.service.PublicUploadService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/qr")
public class QrStatusController {
    private final QRServiceImpl codes;
    private final PublicUploadService uploads;
    public QrStatusController(QRServiceImpl codes, PublicUploadService uploads) { this.codes = codes; this.uploads = uploads; }
    public record ActiveRequest(@NotNull Boolean active) {}
    @GetMapping("/public/{id}") public PublicUploadService.Destination destination(@PathVariable UUID id) {
        return uploads.resolve(id);
    }
    @PatchMapping("/{id}/status") public Map<String, Boolean> update(@PathVariable UUID id, @Valid @RequestBody ActiveRequest request) {
        codes.setActive(id, request.active());
        return Map.of("active", request.active());
    }
}
