package com.akashgpt.saasprint.impl;

import com.akashgpt.saasprint.exception.ResourceNotFoundException;
import com.akashgpt.saasprint.model.db.*;
import com.akashgpt.saasprint.model.response.QRCodeResponse;
import com.akashgpt.saasprint.repository.*;
import com.akashgpt.saasprint.service.*;
import io.swagger.v3.oas.annotations.media.Schema;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.*;

@Service
public class QRServiceImpl implements QRService {
    private static final String CURRENCY = "INR";
    private final DocumentService documents;
    private final UserRepo users;
    private final QRCodeRepo codes;
    private final FileUploadService storage;
    private final QrPaymentGateway payments;
    private final String frontend;
    private final int price;
    private final boolean awsStorageEnabled;

    public record Price(int amountPaise, String currency) {}

    public Price price() {
        return new Price(price, CURRENCY);
    }

    public QRServiceImpl(DocumentService documents, UserRepo users, QRCodeRepo codes,
            FileUploadService storage, QrPaymentGateway payments,
            @Value("${app.frontend-base-url:http://localhost:3000}") String frontend,
            @Value("${app.qr-price-paise:${QR_PRICE_PAISE:1000}}") int price,
            @Value("${app.aws.enabled:false}") boolean awsStorageEnabled) {
        this.documents = documents;
        this.users = users;
        this.codes = codes;
        this.storage = storage;
        this.payments = payments;
        this.frontend = frontend;
        this.price = price;
        this.awsStorageEnabled = awsStorageEnabled;
        if (price < 100)
            throw new IllegalArgumentException("QR price must be at least 100 paise");
    }

    private User owner() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated())
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        User user = users.findByUsername(auth.getName());
        if (user == null)
            throw new ResourceNotFoundException("User not found");
        return user;
    }

    private QRCode locked(UUID id) {
        return codes.findOwnedForUpdate(id, owner().getId())
                .orElseThrow(() -> new ResourceNotFoundException("QR code not found"));
    }

    @Schema(description = "Razorpay checkout details for a pending QR code")
    public record Checkout(
            @Schema(description = "Pending QR record ID", example = "3f54dcb8-5119-4b93-a88f-3a3b8040bcc7") UUID qrId,
            @Schema(description = "Razorpay order ID", example = "order_Qwerty123") String orderId,
            @Schema(description = "Public Razorpay key ID", example = "public_key_id") String keyId,
            @Schema(description = "Checkout amount in the smallest currency unit", example = "1000") int amount,
            @Schema(description = "ISO 4217 currency code", example = "INR") String currency) {
    }

    @Transactional
    public Checkout createOrder(String name) {
        User user = owner();
        QRCode qr = new QRCode();
        qr.setUser(user);
        qr.setName(name.trim());
        qr.setAmountPaise(price);
        qr.setCurrency(CURRENCY);
        var order = payments.createOrder(price, CURRENCY, UUID.randomUUID().toString());
        qr.setPaymentOrderId(order.id());
        codes.saveAndFlush(qr);
        return checkout(qr);
    }

    private Checkout checkout(QRCode qr) {
        return new Checkout(qr.getId(), qr.getPaymentOrderId(), payments.keyId(), qr.getAmountPaise(),
                qr.getCurrency());
    }

    @Transactional(readOnly = true)
    public Checkout checkout(UUID id) {
        QRCode qr = codes.findByIdAndUser_Id(id, owner().getId())
                .orElseThrow(() -> new ResourceNotFoundException("QR code not found"));
        if (qr.getPaymentStatus() != QRPaymentStatus.PENDING || qr.getPaymentOrderId() == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This QR does not need a new checkout");
        return checkout(qr);
    }

    @Transactional
    public QRCodeResponse verifyPayment(UUID id, QrPaymentGateway.Proof proof) throws Exception {
        QRCode qr = locked(id);
        if (qr.getPaymentStatus() == QRPaymentStatus.PAID)
            return view(qr);
        if (qr.getPaymentStatus() != QRPaymentStatus.PENDING || qr.getPaymentOrderId() == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No pending payment for this QR");
        var payment = payments.verifiedPayment(qr.getPaymentOrderId(), qr.getAmountPaise(), qr.getCurrency(), proof);
        qr.setPaymentId(payment.id());
        qr.setPaymentStatus(QRPaymentStatus.PAID);
        qr.setPaidAt(Instant.now());
        codes.saveAndFlush(qr);
        return view(qr);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public BufferedImage generateQR(UUID id) throws Exception {
        QRCode qr = locked(id);
        if (qr.getPaymentStatus() != QRPaymentStatus.PAID)
            throw new ResponseStatusException(HttpStatus.PAYMENT_REQUIRED,
                    "Verified payment is required before QR generation");
        // Repeating a request for an already generated QR returns the same code.
        if (qr.getGeneratedAt() != null)
            return documents.generateQRCode(destination(qr));
        String destination = destination(qr);
        BufferedImage image = documents.generateQRCode(destination);
        if (awsStorageEnabled) {
            String imageUrl = storage.uploadFile(image, "qr/" + qr.getId() + ".png");
            qr.setQrStorageUrl(imageUrl);
        }
        qr.setQrCodeUrl(destination);
        qr.setGeneratedAt(Instant.now());
        qr.setActive(true);
        codes.saveAndFlush(qr);
        return image;
    }

    @Transactional(readOnly = true)
    public List<QRCodeResponse> list() throws Exception {
        var result = new ArrayList<QRCodeResponse>();
        for (QRCode qr : codes.findAllByUser_IdOrderByCreatedAtDesc(owner().getId()))
            result.add(view(qr));
        return result;
    }

    private String destination(QRCode qr) {
        return frontend.replaceAll("/$", "") + "/upload/" + qr.getId();
    }

    @Transactional
    public void setActive(UUID id, boolean active) {
        QRCode qr = locked(id);
        if (qr.getPaymentStatus() != QRPaymentStatus.PAID || qr.getGeneratedAt() == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Generate the paid QR before changing its status");
        qr.setActive(active);
        codes.saveAndFlush(qr);
    }

    private QRCodeResponse view(QRCode qr) throws Exception {
        String image = null;
        if (qr.getGeneratedAt() != null && qr.getPaymentStatus() == QRPaymentStatus.PAID) {
            var bytes = new ByteArrayOutputStream();
            ImageIO.write(documents.generateQRCode(destination(qr)), "PNG", bytes);
            image = "data:image/png;base64," + Base64.getEncoder().encodeToString(bytes.toByteArray());
        }
        return new QRCodeResponse(qr.getId(), qr.getName(), qr.getGeneratedAt() == null ? null : destination(qr), qr.isActive(),
                qr.getPaymentStatus(), qr.getCreatedAt(), qr.getGeneratedAt(), image, qr.getAmountPaise(),
                qr.getCurrency());
    }
}
