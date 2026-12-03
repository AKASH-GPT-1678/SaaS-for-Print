package com.akashgpt.saasprint;

import com.akashgpt.saasprint.model.db.*;
import com.akashgpt.saasprint.repository.*;
import com.akashgpt.saasprint.service.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.messaging.simp.user.*;
import org.springframework.mock.web.MockMultipartFile;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:mvp;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false",
    "jwt.secret=test-signing-key-with-at-least-32-characters",
    "app.aws.enabled=false", "spring.mail.host=", "app.frontend-base-url=http://localhost:3000"
})
@AutoConfigureMockMvc
class MvpWorkflowTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepo users;
    @Autowired QRCodeRepo codes;
    @Autowired PrintJobRepo jobs;
    @Autowired JwtService jwt;
    @Autowired PasswordEncoder encoder;
    @MockitoBean PasswordMailService mail;
    @MockitoBean SimpUserRegistry registry;
    User shop;
    QRCode qr;
    String token;
    @BeforeEach void setup() {
        jobs.deleteAll(); codes.deleteAll(); users.deleteAll();
        shop = new User(); shop.setUsername("cityprint"); shop.setEmail("owner@example.com");
        shop.setPassword(encoder.encode("old-password")); shop.setShopName("City Print");
        shop = users.saveAndFlush(shop);
        token = jwt.generateToken(shop.getUsername());
        qr = new QRCode(); qr.setUser(shop); qr.setName("Counter"); qr.setPaymentStatus(QRPaymentStatus.PAID);
        qr.setGeneratedAt(Instant.now()); qr.setActive(true);
        qr = codes.saveAndFlush(qr);
    }
    private void online() {
        var user = mock(SimpUser.class); var session = mock(SimpSession.class); var subscription = mock(SimpSubscription.class);
        when(user.getPrincipal()).thenReturn(new com.akashgpt.saasprint.config.WebSocketConfig.ShopSession(shop.getId(), 0, Instant.now().plusSeconds(60)));
        when(registry.getUser(shop.getId().toString())).thenReturn(user);
        when(user.getSessions()).thenReturn(Set.of(session));
        when(session.getSubscriptions()).thenReturn(Set.of(subscription));
        when(subscription.getDestination()).thenReturn("/topic/user/" + shop.getId());
    }
    @Test void batchGetsOneCodeAndSavedStatusWithoutStoringDocuments() throws Exception {
        online();
        mvc.perform(multipart("/docs/upload")
            .file(new MockMultipartFile("file", "a.txt", "text/plain", "first".getBytes()))
            .file(new MockMultipartFile("file", "b.txt", "text/plain", "second".getBytes()))
            .param("receiverId", shop.getId().toString()).param("qrId", qr.getId().toString()).param("note", "Two copies"))
            .andExpect(status().isAccepted()).andExpect(jsonPath("$.collectionCode").value("P0001"))
            .andExpect(jsonPath("$.fileCount").value(2)).andExpect(jsonPath("$.status").value("NEW"));
        var job = jobs.findAll().getFirst();
        mvc.perform(patch("/jobs/" + job.getId() + "/status").header("Authorization", "Bearer " + token)
            .contentType("application/json").content("{\"status\":\"PRINTING\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PRINTING"));
        mvc.perform(patch("/jobs/" + job.getId() + "/status").header("Authorization", "Bearer " + token)
            .contentType("application/json").content("{\"status\":\"DONE\"}")).andExpect(status().isOk());
        mvc.perform(get("/jobs").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("DONE"));
        assertEquals(1, users.findById(shop.getId()).orElseThrow().getCollectionSequence());
    }
    @Test void offlineOrPausedQrCannotCreateAJob() throws Exception {
        mvc.perform(multipart("/docs/upload").file(new MockMultipartFile("file", "a.txt", "text/plain", new byte[]{1}))
            .param("receiverId", shop.getId().toString()).param("qrId", qr.getId().toString())).andExpect(status().isServiceUnavailable());
        mvc.perform(patch("/qr/" + qr.getId() + "/status").header("Authorization", "Bearer " + token)
            .contentType("application/json").content("{\"active\":false}")).andExpect(status().isOk());
        mvc.perform(get("/qr/public/" + qr.getId())).andExpect(status().isGone());
        mvc.perform(multipart("/docs/upload").file(new MockMultipartFile("file", "a.txt", "text/plain", new byte[]{1}))
            .param("receiverId", shop.getId().toString()).param("qrId", qr.getId().toString())).andExpect(status().isGone());
        assertEquals(0, jobs.count());
        mvc.perform(patch("/qr/" + qr.getId() + "/status").header("Authorization", "Bearer " + token)
            .contentType("application/json").content("{\"active\":true}")).andExpect(status().isOk());
        mvc.perform(get("/qr/public/" + qr.getId())).andExpect(status().isOk()).andExpect(jsonPath("$.shopName").value("City Print"));
    }
    @Test void anotherShopCannotAccessJobsOrPauseQr() throws Exception {
        online();
        mvc.perform(multipart("/docs/upload").file(new MockMultipartFile("file", "a.txt", "text/plain", new byte[]{1}))
            .param("receiverId", shop.getId().toString()).param("qrId", qr.getId().toString())).andExpect(status().isAccepted());
        User other = new User(); other.setUsername("another"); other.setEmail("another@example.com"); other.setPassword(encoder.encode("password"));
        users.saveAndFlush(other);
        String otherToken = jwt.generateToken(other.getUsername());
        mvc.perform(get("/jobs").header("Authorization", "Bearer " + otherToken)).andExpect(status().isOk()).andExpect(content().json("[]"));
        mvc.perform(patch("/jobs/" + jobs.findAll().getFirst().getId() + "/status").header("Authorization", "Bearer " + otherToken)
            .contentType("application/json").content("{\"status\":\"DONE\"}")).andExpect(status().isNotFound());
        mvc.perform(patch("/qr/" + qr.getId() + "/status").header("Authorization", "Bearer " + otherToken)
            .contentType("application/json").content("{\"active\":false}")).andExpect(status().isNotFound());
    }
    @Test void resetLinksAreHashedSingleUseAndRevokePreviousTokens() throws Exception {
        var link = new AtomicReference<String>();
        doAnswer(invocation -> { link.set(invocation.getArgument(1)); return null; }).when(mail).sendReset(eq(shop.getEmail()), anyString());
        String request = "{\"email\":\"owner@example.com\"}";
        mvc.perform(post("/auth/forgot-password").contentType("application/json").content(request)).andExpect(status().isOk());
        String reset = link.get().substring(link.get().indexOf("token=") + 6);
        User stored = users.findById(shop.getId()).orElseThrow();
        assertNotEquals(reset, stored.getResetTokenHash()); assertEquals(64, stored.getResetTokenHash().length());
        String body = "{\"token\":\"" + reset + "\",\"newPassword\":\"a-new-password\"}";
        mvc.perform(post("/auth/reset-password").contentType("application/json").content(body)).andExpect(status().isOk());
        assertTrue(encoder.matches("a-new-password", users.findById(shop.getId()).orElseThrow().getPassword()));
        mvc.perform(post("/auth/reset-password").contentType("application/json").content(body)).andExpect(status().isBadRequest());
        mvc.perform(get("/account").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
    }
    @Test void expiredResetAndWrongCurrentPasswordCannotChangePassword() throws Exception {
        User stored = users.findById(shop.getId()).orElseThrow();
        String reset = "x".repeat(43);
        stored.setResetTokenHash(java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(reset.getBytes())));
        stored.setResetExpiresAt(Instant.now().minusSeconds(1)); users.saveAndFlush(stored);
        mvc.perform(post("/auth/reset-password").contentType("application/json")
            .content("{\"token\":\"" + reset + "\",\"newPassword\":\"a-new-password\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/account/change-password").header("Authorization", "Bearer " + token).contentType("application/json")
            .content("{\"currentPassword\":\"wrong\",\"newPassword\":\"a-new-password\"}")).andExpect(status().isBadRequest());
        assertTrue(encoder.matches("old-password", users.findById(shop.getId()).orElseThrow().getPassword()));
    }
    @Test void updatesShopNameAndChangesPasswordWithCurrentProof() throws Exception {
        mvc.perform(patch("/account").header("Authorization", "Bearer " + token).contentType("application/json")
            .content("{\"shopName\":\"New City Print\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.shopName").value("New City Print"));
        mvc.perform(get("/qr/public/" + qr.getId())).andExpect(jsonPath("$.shopName").value("New City Print"));
        mvc.perform(post("/account/change-password").header("Authorization", "Bearer " + token).contentType("application/json")
            .content("{\"currentPassword\":\"old-password\",\"newPassword\":\"a-new-password\"}")).andExpect(status().isOk());
        mvc.perform(get("/account").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
    }
    @Test void unknownEmailHasTheSamePublicResponseAndRequestsAreThrottled() throws Exception {
        var known = mvc.perform(post("/auth/forgot-password").contentType("application/json").content("{\"email\":\"owner@example.com\"}"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        mvc.perform(post("/auth/forgot-password").contentType("application/json").content("{\"email\":\"owner@example.com\"}")).andExpect(status().isOk());
        mvc.perform(post("/auth/forgot-password").contentType("application/json").content("{\"email\":\"missing@example.com\"}"))
            .andExpect(status().isOk()).andExpect(content().string(known));
        verify(mail, times(1)).sendReset(eq(shop.getEmail()), anyString());
    }
}
