package com.akashgpt.saasprint;

import com.akashgpt.saasprint.config.WebSocketConfig;
import com.akashgpt.saasprint.model.db.JobStatus;
import com.akashgpt.saasprint.model.db.QRCode;
import com.akashgpt.saasprint.model.db.QRPaymentStatus;
import com.akashgpt.saasprint.model.db.User;
import com.akashgpt.saasprint.repository.PrintJobRepo;
import com.akashgpt.saasprint.repository.QRCodeRepo;
import com.akashgpt.saasprint.repository.UserRepo;
import com.akashgpt.saasprint.service.JwtService;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.messaging.simp.user.SimpSession;
import org.springframework.messaging.simp.user.SimpSubscription;
import org.springframework.messaging.simp.user.SimpUser;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:shopjobs;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false",
    "jwt.secret=test-signing-key-with-at-least-32-characters",
    "app.aws.enabled=false", "spring.mail.host="
})
@AutoConfigureMockMvc
class ShopJobsApiTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepo users;
    @Autowired QRCodeRepo codes;
    @Autowired PrintJobRepo jobs;
    @Autowired JwtService jwt;
    @Autowired PasswordEncoder encoder;
    @MockitoBean SimpUserRegistry registry;

    private User shop;
    private QRCode qr;
    private String auth;

    @BeforeEach void setup() {
        jobs.deleteAll(); codes.deleteAll(); users.deleteAll();
        shop = user("jobs-shop");
        qr = qr(shop, QRPaymentStatus.PAID, true);
        auth = "Bearer " + jwt.generateToken(shop.getUsername());
        online(shop);
    }

    private User user(String name) {
        var u = new User();
        u.setUsername(name); u.setEmail(name + "@example.com"); u.setPassword(encoder.encode("password-1"));
        return users.saveAndFlush(u);
    }

    private QRCode qr(User owner, QRPaymentStatus payment, boolean generated) {
        var code = new QRCode();
        code.setUser(owner); code.setName("Counter"); code.setPaymentStatus(payment); code.setActive(true);
        if (generated) code.setGeneratedAt(Instant.now());
        return codes.saveAndFlush(code);
    }

    private void online(User target) {
        var simpUser = mock(SimpUser.class);
        var session = mock(SimpSession.class);
        var subscription = mock(SimpSubscription.class);
        when(simpUser.getPrincipal()).thenReturn(new WebSocketConfig.ShopSession(target.getId(), 0, Instant.now().plusSeconds(60)));
        when(registry.getUser(target.getId().toString())).thenReturn(simpUser);
        when(simpUser.getSessions()).thenReturn(Set.of(session));
        when(session.getSubscriptions()).thenReturn(Set.of(subscription));
        when(subscription.getDestination()).thenReturn("/topic/user/" + target.getId());
    }

    private MockMultipartFile file(String name) { return new MockMultipartFile("file", name, "text/plain", "hello".getBytes()); }

    private org.springframework.test.web.servlet.ResultActions upload(UUID receiver, UUID code, String note, MockMultipartFile... files) throws Exception {
        var request = multipart("/docs/upload").param("receiverId", receiver.toString()).param("qrId", code.toString());
        for (var f : files) request.file(f);
        if (note != null) request.param("note", note);
        return mvc.perform(request);
    }

    private UUID newJob() throws Exception {
        upload(shop.getId(), qr.getId(), null, file("a.txt")).andExpect(status().isAccepted());
        return jobs.findAll().getFirst().getId();
    }

    private org.springframework.test.web.servlet.ResultActions setStatus(UUID id, String header, String body) throws Exception {
        var request = patch("/jobs/" + id + "/status").contentType("application/json").content(body);
        if (header != null) request.header("Authorization", header);
        return mvc.perform(request);
    }

    @Test void jobEndpointsRejectMissingOrInvalidTokens() throws Exception {
        UUID id = newJob();
        mvc.perform(get("/jobs")).andExpect(status().isUnauthorized());
        mvc.perform(get("/jobs").header("Authorization", "Bearer garbage")).andExpect(status().isUnauthorized());
        setStatus(id, null, "{\"status\":\"DONE\"}").andExpect(status().isUnauthorized());
        setStatus(id, "Bearer garbage", "{\"status\":\"DONE\"}").andExpect(status().isUnauthorized());
        mvc.perform(patch("/qr/" + qr.getId() + "/status").contentType("application/json").content("{\"active\":false}"))
            .andExpect(status().isUnauthorized());
        assertEquals(JobStatus.NEW, jobs.findById(id).orElseThrow().getStatus());
        assertEquals(true, codes.findById(qr.getId()).orElseThrow().isActive());
    }

    @Test void newJobStartsAsNewAndStatusMovesThroughPrintingToDone() throws Exception {
        UUID id = newJob();
        mvc.perform(get("/jobs").header("Authorization", auth)).andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].status").value("NEW"))
            .andExpect(jsonPath("$[0].fileCount").value(1)).andExpect(jsonPath("$[0].collectionCode").value("P0001"));
        setStatus(id, auth, "{\"status\":\"PRINTING\"}").andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(id.toString())).andExpect(jsonPath("$.status").value("PRINTING"));
        assertEquals(JobStatus.PRINTING, jobs.findById(id).orElseThrow().getStatus());
        setStatus(id, auth, "{\"status\":\"DONE\"}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("DONE"));
        assertEquals(JobStatus.DONE, jobs.findById(id).orElseThrow().getStatus());
    }

    @Test void invalidStatusValueOrMissingStatusIsRejectedAndJobUnchanged() throws Exception {
        UUID id = newJob();
        setStatus(id, auth, "{\"status\":\"CANCELLED\"}").andExpect(status().isBadRequest());
        setStatus(id, auth, "{\"status\":null}").andExpect(status().isBadRequest());
        setStatus(id, auth, "{}").andExpect(status().isBadRequest());
        setStatus(id, auth, "not json").andExpect(status().isBadRequest());
        assertEquals(JobStatus.NEW, jobs.findById(id).orElseThrow().getStatus());
    }

    @Test void unknownJobReturnsNotFound() throws Exception {
        setStatus(UUID.randomUUID(), auth, "{\"status\":\"DONE\"}").andExpect(status().isNotFound())
            .andExpect(jsonPath("$.message").value("Job not found"));
    }

    @Test void malformedJobIdIsAClientError() throws Exception {
        mvc.perform(patch("/jobs/not-a-uuid/status").header("Authorization", auth)
            .contentType("application/json").content("{\"status\":\"DONE\"}")).andExpect(status().is4xxClientError());
    }

    @Test void otherShopCannotSeeOrChangeJobAndJobStaysUnchanged() throws Exception {
        UUID id = newJob();
        var other = user("other-jobs-shop");
        String otherAuth = "Bearer " + jwt.generateToken(other.getUsername());
        mvc.perform(get("/jobs").header("Authorization", otherAuth)).andExpect(status().isOk()).andExpect(content().json("[]"));
        setStatus(id, otherAuth, "{\"status\":\"DONE\"}").andExpect(status().isNotFound());
        assertEquals(JobStatus.NEW, jobs.findById(id).orElseThrow().getStatus());
    }

    @Test void collectionCodesIncreasePerShopAndAreIndependentBetweenShops() throws Exception {
        newJob();
        upload(shop.getId(), qr.getId(), null, file("b.txt")).andExpect(status().isAccepted())
            .andExpect(jsonPath("$.collectionCode").value("P0002"));
        var other = user("second-jobs-shop");
        var otherQr = qr(other, QRPaymentStatus.PAID, true);
        online(other);
        upload(other.getId(), otherQr.getId(), null, file("c.txt")).andExpect(status().isAccepted())
            .andExpect(jsonPath("$.collectionCode").value("P0001"));
        mvc.perform(get("/jobs").header("Authorization", auth)).andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].collectionCode").value("P0002"));
    }

    @Test void uploadRejectsBadBatchesAndCreatesNoJob() throws Exception {
        upload(shop.getId(), qr.getId(), "x".repeat(301), file("a.txt")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Note must be 300 characters or fewer"));
        upload(shop.getId(), qr.getId(), null, new MockMultipartFile("file", "a.exe", "application/x-msdownload", new byte[]{1}))
            .andExpect(status().isBadRequest());
        var many = new MockMultipartFile[21];
        for (int i = 0; i < many.length; i++) many[i] = file("f" + i + ".txt");
        upload(shop.getId(), qr.getId(), null, many).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Choose between 1 and 20 files"));
        mvc.perform(multipart("/docs/upload").param("receiverId", shop.getId().toString()).param("qrId", qr.getId().toString()))
            .andExpect(status().isBadRequest());
        assertEquals(0, jobs.count());
        upload(shop.getId(), qr.getId(), "y".repeat(300), file("a.txt")).andExpect(status().isAccepted());
        assertEquals(1, jobs.count());
    }

    @Test void uploadWithUnknownQrOrQrOfAnotherShopIsNotFound() throws Exception {
        upload(shop.getId(), UUID.randomUUID(), null, file("a.txt")).andExpect(status().isNotFound());
        var other = user("third-jobs-shop");
        upload(other.getId(), qr.getId(), null, file("a.txt")).andExpect(status().isNotFound());
        assertEquals(0, jobs.count());
    }

    @Test void unpaidOrUngeneratedQrCannotReceiveUploadsOrBeResolvedPublicly() throws Exception {
        var unpaid = qr(shop, QRPaymentStatus.PENDING, true);
        var notGenerated = qr(shop, QRPaymentStatus.PAID, false);
        for (var code : new QRCode[]{unpaid, notGenerated}) {
            mvc.perform(get("/qr/public/" + code.getId())).andExpect(status().isGone());
            upload(shop.getId(), code.getId(), null, file("a.txt")).andExpect(status().isGone());
        }
        assertEquals(0, jobs.count());
    }

    @Test void publicQrLookupForUnknownIdIsNotFoundAndNeedsNoToken() throws Exception {
        mvc.perform(get("/qr/public/" + UUID.randomUUID())).andExpect(status().isNotFound());
        mvc.perform(get("/qr/public/" + qr.getId())).andExpect(status().isOk())
            .andExpect(jsonPath("$.qrId").value(qr.getId().toString()))
            .andExpect(jsonPath("$.receiverId").value(shop.getId().toString()))
            .andExpect(jsonPath("$.shopName").value("jobs-shop"));
    }

    @Test void qrStatusRejectsMissingFlagUnknownQrAndUnpaidQr() throws Exception {
        mvc.perform(patch("/qr/" + qr.getId() + "/status").header("Authorization", auth)
            .contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        mvc.perform(patch("/qr/" + UUID.randomUUID() + "/status").header("Authorization", auth)
            .contentType("application/json").content("{\"active\":false}")).andExpect(status().isNotFound());
        var unpaid = qr(shop, QRPaymentStatus.PENDING, false);
        mvc.perform(patch("/qr/" + unpaid.getId() + "/status").header("Authorization", auth)
            .contentType("application/json").content("{\"active\":false}")).andExpect(status().isConflict());
        assertEquals(true, codes.findById(unpaid.getId()).orElseThrow().isActive());
    }

    @Test void qrStatusResponseEchoesTheNewValueAndPersistsIt() throws Exception {
        mvc.perform(patch("/qr/" + qr.getId() + "/status").header("Authorization", auth)
            .contentType("application/json").content("{\"active\":false}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
        assertEquals(false, codes.findById(qr.getId()).orElseThrow().isActive());
    }
}
