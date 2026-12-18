package com.akashgpt.saasprint.controller;

import com.akashgpt.saasprint.service.AgreementTemplateService;
import com.akashgpt.saasprint.service.AgreementTemplateService.Detail;
import com.akashgpt.saasprint.service.AgreementTemplateService.SaveRequest;
import com.akashgpt.saasprint.service.AgreementTemplateService.Summary;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/agreement-templates")
public class AgreementTemplateController {
    private final AgreementTemplateService templates;

    public AgreementTemplateController(AgreementTemplateService templates) { this.templates = templates; }

    @GetMapping
    public List<Summary> list() { return templates.list(); }

    @GetMapping("/{id}")
    public Detail get(@PathVariable UUID id) { return templates.get(id); }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Detail create(@RequestPart("template") SaveRequest template,
                         @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return templates.save(null, template, images == null ? List.of() : images);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Detail update(@PathVariable UUID id, @RequestPart("template") SaveRequest template,
                         @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return templates.save(id, template, images == null ? List.of() : images);
    }

    @GetMapping("/{id}/assets/{assetId}")
    public ResponseEntity<byte[]> image(@PathVariable UUID id, @PathVariable UUID assetId) {
        var image = templates.image(id, assetId);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .contentType(MediaType.parseMediaType(image.contentType())).body(image.bytes());
    }
}
