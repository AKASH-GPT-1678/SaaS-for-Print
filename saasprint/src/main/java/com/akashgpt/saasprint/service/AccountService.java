package com.akashgpt.saasprint.service;

import com.akashgpt.saasprint.model.db.User;
import com.akashgpt.saasprint.repository.UserRepo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.*;

@Service
public class AccountService {
    private final UserRepo users;
    private final CurrentShop currentShop;
    private final PasswordEncoder encoder;
    private final PasswordMailService mail;
    private final String frontend;
    private final SecureRandom random = new SecureRandom();

    public AccountService(UserRepo users, CurrentShop currentShop, PasswordEncoder encoder, PasswordMailService mail,
            @Value("${app.frontend-base-url:http://localhost:3000}") String frontend) {
        this.users = users;
        this.currentShop = currentShop;
        this.encoder = encoder;
        this.mail = mail;
        this.frontend = frontend;
    }

    public record Profile(UUID id, String email, String username, String shopName) {
    }

    public Profile profile() {
        return profile(currentShop.get());
    }

    private Profile profile(User user) {
        return new Profile(user.getId(), user.getEmail(), user.getUsername(),
                user.getShopName() == null || user.getShopName().isBlank() ? user.getUsername() : user.getShopName());
    }

    @Transactional
    public Profile updateShopName(String name) {
        if (name == null || name.isBlank() || name.strip().length() > 80)
            throw new IllegalArgumentException("Shop name must be 1–80 characters");
        User user = users.findByIdForUpdate(currentShop.get().getId()).orElseThrow();
        user.setShopName(name.strip());
        return profile(users.save(user));
    }

    @Transactional
    public void changePassword(String current, String password) {
        User user = users.findByIdForUpdate(currentShop.get().getId()).orElseThrow();
        if (current == null || !encoder.matches(current, user.getPassword()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
        replacePassword(user, password);
    }

    @Transactional
    public void forgot(String email) {
        mail.requireConfigured();
        User user = users.findByEmailForUpdate(email.strip().toLowerCase(Locale.ROOT)).orElse(null);
        if (user == null)
            return;
        Instant now = Instant.now();
        if (user.getResetRequestedAt() != null && user.getResetRequestedAt().plusSeconds(60).isAfter(now))
            return;
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        user.setResetTokenHash(hash(token));
        user.setResetExpiresAt(now.plusSeconds(900));
        user.setResetRequestedAt(now);
        users.save(user);
        mail.sendReset(user.getEmail(), frontend.replaceAll("/$", "") + "/reset-password?token=" + token);
    }

    @Transactional
    public void reset(String token, String password) {
        if (token == null || token.length() < 40 || token.length() > 100)
            throw invalidReset();
        User user = users.findByResetTokenHashForUpdate(hash(token)).orElseThrow(this::invalidReset);
        if (user.getResetExpiresAt() == null || !user.getResetExpiresAt().isAfter(Instant.now()))
            throw invalidReset();
        replacePassword(user, password);
    }

    private ResponseStatusException invalidReset() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "This reset link is invalid or expired. Request a new link.");
    }

    private void replacePassword(User user, String password) {
        if (password == null || password.length() < 8 || password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new IllegalArgumentException("Use a password of at least 8 characters and at most 72 UTF-8 bytes");
        if (encoder.matches(password, user.getPassword()))
            throw new IllegalArgumentException("Choose a different password");
        user.setPassword(encoder.encode(password));
        user.setAuthVersion(user.getAuthVersion() == null ? 1 : user.getAuthVersion() + 1);
        user.setResetTokenHash(null);
        user.setResetExpiresAt(null);
        users.save(user);
    }

    static String hash(String value) {
        try {
            return HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
