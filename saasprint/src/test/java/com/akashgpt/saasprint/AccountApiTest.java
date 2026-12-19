package com.akashgpt.saasprint;

import com.akashgpt.saasprint.model.db.User;
import com.akashgpt.saasprint.repository.PrintJobRepo;
import com.akashgpt.saasprint.repository.QRCodeRepo;
import com.akashgpt.saasprint.repository.UserRepo;
import com.akashgpt.saasprint.service.JwtService;
import com.akashgpt.saasprint.service.PasswordMailService;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:accountapi;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false",
    "jwt.secret=test-signing-key-with-at-least-32-characters",
    "app.aws.enabled=false", "spring.mail.host=", "app.frontend-base-url=http://localhost:3000/"
})
@AutoConfigureMockMvc
class AccountApiTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepo users;
    @Autowired QRCodeRepo codes;
    @Autowired PrintJobRepo jobs;
    @Autowired JwtService jwt;
    @Autowired PasswordEncoder encoder;
    @MockitoBean PasswordMailService mail;

    private User shop;
    private String auth;

    @BeforeEach void setup() {
        jobs.deleteAll(); codes.deleteAll(); users.deleteAll();
        shop = new User();
        shop.setUsername("account-shop"); shop.setEmail("owner@example.com"); shop.setPassword(encoder.encode("old-password"));
        shop = users.saveAndFlush(shop);
        auth = "Bearer " + jwt.generateToken(shop.getUsername());
    }

    private ResultActions json(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String header, String body) throws Exception {
        request.contentType("application/json").content(body);
        if (header != null) request.header("Authorization", header);
        return mvc.perform(request);
    }

    private User stored() { return users.findById(shop.getId()).orElseThrow(); }

    private String sha256(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes()));
    }

    private String requestResetToken() throws Exception {
        var link = new AtomicReference<String>();
        doAnswer(call -> { link.set(call.getArgument(1)); return null; }).when(mail).sendReset(eq(shop.getEmail()), anyString());
        json(post("/auth/forgot-password"), null, "{\"email\":\"owner@example.com\"}").andExpect(status().isOk());
        return link.get().substring(link.get().indexOf("token=") + 6);
    }

    private void storeReset(String token, Instant expires) throws Exception {
        var u = stored();
        u.setResetTokenHash(sha256(token)); u.setResetExpiresAt(expires);
        users.saveAndFlush(u);
    }

    private String reset(String token, String password) {
        return "{\"token\":\"" + token + "\",\"newPassword\":\"" + password + "\"}";
    }

    @Test void accountEndpointsRequireAValidToken() throws Exception {
        for (String header : new String[]{null, "Bearer garbage"}) {
            mvc.perform(header == null ? get("/account") : get("/account").header("Authorization", header))
                .andExpect(status().isUnauthorized());
            json(patch("/account"), header, "{\"shopName\":\"Hacked\"}").andExpect(status().isUnauthorized());
            json(post("/account/change-password"), header, "{\"currentPassword\":\"old-password\",\"newPassword\":\"a-new-password\"}")
                .andExpect(status().isUnauthorized());
        }
        assertNull(stored().getShopName());
        assertTrue(encoder.matches("old-password", stored().getPassword()));
    }

    @Test void profileShowsEmailUsernameAndFallsBackToUsernameForShopName() throws Exception {
        mvc.perform(get("/account").header("Authorization", auth)).andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(shop.getId().toString())).andExpect(jsonPath("$.email").value("owner@example.com"))
            .andExpect(jsonPath("$.username").value("account-shop")).andExpect(jsonPath("$.shopName").value("account-shop"))
            .andExpect(jsonPath("$.password").doesNotExist());
    }

    @Test void shopNameIsTrimmedAndSaved() throws Exception {
        json(patch("/account"), auth, "{\"shopName\":\"  Sharma Copy Centre  \"}").andExpect(status().isOk())
            .andExpect(jsonPath("$.shopName").value("Sharma Copy Centre"));
        assertEquals("Sharma Copy Centre", stored().getShopName());
        json(patch("/account"), auth, "{\"shopName\":\"" + "x".repeat(80) + "\"}").andExpect(status().isOk());
    }

    @Test void blankMissingOrOverlongShopNameIsRejectedAndNotSaved() throws Exception {
        json(patch("/account"), auth, "{\"shopName\":\"Keep\"}").andExpect(status().isOk());
        for (String body : new String[]{"{\"shopName\":\"\"}", "{\"shopName\":\"   \"}", "{}", "{\"shopName\":null}",
            "{\"shopName\":\"" + "x".repeat(81) + "\"}"}) {
            json(patch("/account"), auth, body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").exists());
        }
        assertEquals("Keep", stored().getShopName());
    }

    @Test void changePasswordStoresHashRevokesOldTokensAndNewLoginTokenWorks() throws Exception {
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"old-password\",\"newPassword\":\"a-new-password\"}")
            .andExpect(status().isOk()).andExpect(jsonPath("$.message").value("Password changed. Sign in again on your devices."));
        var after = stored();
        assertNotEquals("a-new-password", after.getPassword());
        assertTrue(encoder.matches("a-new-password", after.getPassword()));
        assertEquals(1, after.getAuthVersion());
        mvc.perform(get("/account").header("Authorization", auth)).andExpect(status().isUnauthorized());
        mvc.perform(get("/account").header("Authorization", "Bearer " + jwt.generateToken(shop.getUsername(), 1)))
            .andExpect(status().isOk());
        mvc.perform(get("/account").header("Authorization", "Bearer " + jwt.generateToken(shop.getUsername(), 2)))
            .andExpect(status().isUnauthorized());
    }

    @Test void changePasswordRejectsWrongCurrentPasswordShortNewPasswordSamePasswordAndBlankFields() throws Exception {
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"wrong\",\"newPassword\":\"a-new-password\"}")
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Current password is incorrect"));
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"old-password\",\"newPassword\":\"short\"}")
            .andExpect(status().isBadRequest());
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"old-password\",\"newPassword\":\"" + "x".repeat(73) + "\"}")
            .andExpect(status().isBadRequest());
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"old-password\",\"newPassword\":\"old-password\"}")
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Choose a different password"));
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"\",\"newPassword\":\"a-new-password\"}")
            .andExpect(status().isBadRequest());
        json(post("/account/change-password"), auth, "{}").andExpect(status().isBadRequest());
        assertTrue(encoder.matches("old-password", stored().getPassword()));
        assertNull(stored().getAuthVersion());
        mvc.perform(get("/account").header("Authorization", auth)).andExpect(status().isOk());
    }

    @Test void passwordOverSeventyTwoBytesIsRejectedEvenWhenUnderSeventyTwoCharacters() throws Exception {
        String multibyte = "\u00e9".repeat(40);
        json(post("/account/change-password"), auth, "{\"currentPassword\":\"old-password\",\"newPassword\":\"" + multibyte + "\"}")
            .andExpect(status().isBadRequest());
        assertTrue(encoder.matches("old-password", stored().getPassword()));
    }

    @Test void forgotPasswordSendsOneLinkWithAnUnguessableTokenStoredOnlyAsHash() throws Exception {
        String token = requestResetToken();
        assertTrue(token.length() >= 40);
        verify(mail).sendReset(eq("owner@example.com"), startsWith("http://localhost:3000/reset-password?token="));
        var after = stored();
        assertEquals(sha256(token), after.getResetTokenHash());
        assertTrue(after.getResetExpiresAt().isAfter(Instant.now().plusSeconds(800)));
        assertTrue(after.getResetExpiresAt().isBefore(Instant.now().plusSeconds(901)));
    }

    @Test void forgotPasswordMatchesEmailCaseInsensitively() throws Exception {
        json(post("/auth/forgot-password"), null, "{\"email\":\"OWNER@Example.com\"}").andExpect(status().isOk());
        verify(mail).sendReset(eq("owner@example.com"), anyString());
    }

    @Test void forgotPasswordGivesSameResponseForUnknownEmailAndSendsNothing() throws Exception {
        var known = json(post("/auth/forgot-password"), null, "{\"email\":\"owner@example.com\"}")
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        json(post("/auth/forgot-password"), null, "{\"email\":\"nobody@example.com\"}")
            .andExpect(status().isOk()).andExpect(content().string(known));
        verify(mail, times(1)).sendReset(anyString(), anyString());
        verify(mail, times(2)).requireConfigured();
    }

    @Test void forgotPasswordRejectsMalformedOrMissingEmail() throws Exception {
        for (String body : new String[]{"{\"email\":\"not-an-email\"}", "{\"email\":\"\"}", "{}", "{\"email\":\"" + "a".repeat(250) + "@example.com\"}"}) {
            json(post("/auth/forgot-password"), null, body).andExpect(status().isBadRequest());
        }
        verify(mail, never()).sendReset(anyString(), anyString());
    }

    @Test void forgotPasswordReportsUnavailableForKnownAndUnknownEmailWhenMailIsNotConfigured() throws Exception {
        doThrow(new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
            "Password recovery is temporarily unavailable. Please contact the shop administrator.")).when(mail).requireConfigured();
        for (String email : new String[]{"owner@example.com", "nobody@example.com"}) {
            json(post("/auth/forgot-password"), null, "{\"email\":\"" + email + "\"}").andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("Password recovery is temporarily unavailable. Please contact the shop administrator."));
        }
        assertNull(stored().getResetTokenHash());
    }

    @Test void resetPasswordWithValidTokenChangesPasswordRevokesTokensAndClearsResetState() throws Exception {
        String token = requestResetToken();
        json(post("/auth/reset-password"), null, reset(token, "brand-new-password")).andExpect(status().isOk())
            .andExpect(jsonPath("$.message").value("Password reset. You can now sign in with your new password."));
        var after = stored();
        assertTrue(encoder.matches("brand-new-password", after.getPassword()));
        assertNull(after.getResetTokenHash());
        assertNull(after.getResetExpiresAt());
        assertEquals(1, after.getAuthVersion());
        mvc.perform(get("/account").header("Authorization", auth)).andExpect(status().isUnauthorized());
    }

    @Test void resetPasswordRejectsExpiredUnknownAndMalformedTokensWithoutChangingPassword() throws Exception {
        String expired = "e".repeat(43);
        storeReset(expired, Instant.now().minusSeconds(1));
        for (String token : new String[]{expired, "u".repeat(43), "short"}) {
            json(post("/auth/reset-password"), null, reset(token, "brand-new-password")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("This reset link is invalid or expired. Request a new link."));
        }
        json(post("/auth/reset-password"), null, reset("t".repeat(101), "brand-new-password")).andExpect(status().isBadRequest());
        assertTrue(encoder.matches("old-password", stored().getPassword()));
        assertNull(stored().getAuthVersion());
    }

    @Test void resetPasswordRejectsWeakPasswordAndKeepsTokenUsableForALaterValidAttempt() throws Exception {
        String token = "w".repeat(43);
        storeReset(token, Instant.now().plusSeconds(600));
        json(post("/auth/reset-password"), null, reset(token, "short")).andExpect(status().isBadRequest());
        json(post("/auth/reset-password"), null, reset(token, "old-password")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Choose a different password"));
        assertTrue(encoder.matches("old-password", stored().getPassword()));
        json(post("/auth/reset-password"), null, reset(token, "a-fine-new-password")).andExpect(status().isOk());
        assertTrue(encoder.matches("a-fine-new-password", stored().getPassword()));
    }

    @Test void resetPasswordRejectsMissingFields() throws Exception {
        json(post("/auth/reset-password"), null, "{}").andExpect(status().isBadRequest());
        json(post("/auth/reset-password"), null, "{\"token\":\"" + "a".repeat(43) + "\"}").andExpect(status().isBadRequest());
    }

    @Test void newResetRequestAfterCooldownRevokesThePreviousToken() throws Exception {
        String first = requestResetToken();
        var u = stored();
        u.setResetRequestedAt(Instant.now().minusSeconds(61));
        users.saveAndFlush(u);
        String second = requestResetToken();
        assertNotEquals(first, second);
        json(post("/auth/reset-password"), null, reset(first, "brand-new-password")).andExpect(status().isBadRequest());
        json(post("/auth/reset-password"), null, reset(second, "brand-new-password")).andExpect(status().isOk());
    }
}
