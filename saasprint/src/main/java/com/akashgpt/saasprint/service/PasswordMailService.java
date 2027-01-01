package com.akashgpt.saasprint.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class PasswordMailService {
    private final ObjectProvider<JavaMailSender> sender;
    private final String from;
    private final String apiKey;

    public PasswordMailService(ObjectProvider<JavaMailSender> sender, @Value("${app.mail.from:}") String from,
            @Value("${app.mail.resend-api-key:}") String apiKey) {
        this.sender = sender;
        this.from = from;
        this.apiKey = apiKey;
    }

    public void requireConfigured() {
        if ((sender.getIfAvailable() == null && apiKey.isBlank()) || from.isBlank())
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Password recovery is temporarily unavailable. Please contact the shop administrator.");
    }

    public void sendReset(String email, String link) {
        requireConfigured();
        if (!apiKey.isBlank()) {
            var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
            factory.setConnectTimeout(5000);
            factory.setReadTimeout(10000);
            var http = new org.springframework.web.client.RestTemplate(factory);
            var headers = new org.springframework.http.HttpHeaders();
            headers.setBearerAuth(apiKey);
            headers.setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
            var body = java.util.Map.of("from", from, "to", java.util.List.of(email),
                    "subject", "Reset your Printar password",
                    "text", "Use this link within 15 minutes to reset your password:\n\n" + link
                            + "\n\nIf you did not request this, you can ignore this email.");
            try {
                http.postForEntity("https://api.resend.com/emails",
                        new org.springframework.http.HttpEntity<>(body, headers), String.class);
            } catch (org.springframework.web.client.RestClientException ex) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Could not send the reset email. Please try again later.");
            }
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Reset your Printar password");
        message.setText("Use this link within 15 minutes to reset your password:\n\n" + link
                + "\n\nIf you did not request this, you can ignore this email.");
        sender.getObject().send(message);
    }
}
