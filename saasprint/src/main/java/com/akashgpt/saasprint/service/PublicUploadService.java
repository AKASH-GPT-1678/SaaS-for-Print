package com.akashgpt.saasprint.service;

import com.akashgpt.saasprint.model.db.*;
import com.akashgpt.saasprint.repository.QRCodeRepo;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@Service
public class PublicUploadService {
    private final QRCodeRepo codes;

    public PublicUploadService(QRCodeRepo codes) {
        this.codes = codes;
    }

    public record Destination(UUID qrId, UUID receiverId, String shopName) {
    }

    @Transactional(readOnly = true)
    public Destination resolve(UUID linkId) {
        QRCode qr = codes.findById(linkId).orElseGet(() -> {
            // Support an old shop-wide printed link only when its QR is unambiguous.
            var legacy = codes.findAllByUser_IdOrderByCreatedAtDesc(linkId).stream()
                    .filter(q -> q.getPaymentStatus() == QRPaymentStatus.PAID && q.getGeneratedAt() != null).toList();
            if (legacy.size() != 1)
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "This upload link is unavailable. Please ask the shop for its current QR code.");
            return legacy.getFirst();
        });
        if (!qr.isActive() || qr.getGeneratedAt() == null || qr.getPaymentStatus() != QRPaymentStatus.PAID)
            throw new ResponseStatusException(HttpStatus.GONE,
                    "This QR code is paused or unavailable. Please speak to the shop.");
        User shop = qr.getUser();
        return new Destination(qr.getId(), shop.getId(),
                shop.getShopName() == null || shop.getShopName().isBlank() ? shop.getUsername() : shop.getShopName());
    }
}
