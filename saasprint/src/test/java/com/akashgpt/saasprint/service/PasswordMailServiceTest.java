package com.akashgpt.saasprint.service;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PasswordMailServiceTest {
    @SuppressWarnings("unchecked")
    private ObjectProvider<JavaMailSender> provider(JavaMailSender sender) {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        when(provider.getObject()).thenReturn(sender);
        return provider;
    }

    @Test void sendsResetLinkThroughMailSenderFromConfiguredAddress() {
        var sender = mock(JavaMailSender.class);
        var service = new PasswordMailService(provider(sender), "noreply@example.com", "");
        service.sendReset("shop@example.com", "http://localhost:3000/reset-password?token=abc");
        var captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(captor.capture());
        var message = captor.getValue();
        assertEquals("noreply@example.com", message.getFrom());
        assertArrayEquals(new String[]{"shop@example.com"}, message.getTo());
        assertEquals("Reset your Printar password", message.getSubject());
        assertTrue(message.getText().contains("http://localhost:3000/reset-password?token=abc"));
        assertTrue(message.getText().contains("15 minutes"));
    }

    @Test void reportsUnavailableWhenNoSenderOrNoFromAddressAndSendsNothing() {
        var sender = mock(JavaMailSender.class);
        var noSender = new PasswordMailService(provider(null), "noreply@example.com", "");
        var noFrom = new PasswordMailService(provider(sender), "", "");
        for (var service : new PasswordMailService[]{noSender, noFrom}) {
            var error = assertThrows(ResponseStatusException.class, service::requireConfigured);
            assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
            assertThrows(ResponseStatusException.class, () -> service.sendReset("shop@example.com", "link"));
        }
        verifyNoInteractions(sender);
    }

    @Test void configuredSenderPassesRequireConfigured() {
        assertDoesNotThrow(() -> new PasswordMailService(provider(mock(JavaMailSender.class)), "noreply@example.com", "").requireConfigured());
    }
}
