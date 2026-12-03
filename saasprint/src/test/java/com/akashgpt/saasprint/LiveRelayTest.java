package com.akashgpt.saasprint;

import com.akashgpt.saasprint.model.db.*;
import com.akashgpt.saasprint.model.response.JobResponse;
import com.akashgpt.saasprint.repository.*;
import com.akashgpt.saasprint.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.messaging.converter.StringMessageConverter;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.*;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.springframework.web.socket.sockjs.client.*;
import java.lang.reflect.Type;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:relay;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.show-sql=false",
    "jwt.secret=test-signing-key-with-at-least-32-characters",
    "app.aws.enabled=false", "spring.mail.host="
})
@DirtiesContext
class LiveRelayTest {
    @Value("${local.server.port}") int port;
    @Autowired UserRepo users;
    @Autowired QRCodeRepo codes;
    @Autowired PrintJobRepo jobs;
    @Autowired JwtService jwt;
    @Autowired SimpUserRegistry registry;

    @Test void actualHttpUploadReachesTheAuthenticatedWebSocketWithItsCollectionCode() throws Exception {
        User shop = new User(); shop.setUsername("live-shop"); shop.setEmail("live@example.com"); shop.setPassword("unused-test-hash");
        shop = users.saveAndFlush(shop);
        QRCode qr = new QRCode(); qr.setUser(shop); qr.setName("Live counter"); qr.setPaymentStatus(QRPaymentStatus.PAID);
        qr.setGeneratedAt(Instant.now()); qr.setActive(true); qr = codes.saveAndFlush(qr);
        var messages = new LinkedBlockingQueue<String>();
        var client = new WebSocketStompClient(new SockJsClient(List.of(new WebSocketTransport(new StandardWebSocketClient()))));
        client.setMessageConverter(new StringMessageConverter() {
            @Override protected boolean supportsMimeType(org.springframework.messaging.MessageHeaders headers) { return true; }
        });
        var headers = new StompHeaders(); headers.add("Authorization", "Bearer " + jwt.generateToken(shop.getUsername()));
        StompSession socket = null;
        try {
            socket = client.connectAsync("http://127.0.0.1:" + port + "/ws", new org.springframework.web.socket.WebSocketHttpHeaders(), headers, new StompSessionHandlerAdapter() {})
                .get(10, TimeUnit.SECONDS);
            socket.subscribe("/topic/user/" + shop.getId(), new StompFrameHandler() {
                @Override public Type getPayloadType(StompHeaders ignored) { return String.class; }
                @Override public void handleFrame(StompHeaders ignored, Object payload) { messages.add((String) payload); }
            });
            boolean subscribed = false;
            for (int i = 0; i < 100; i++) {
                var connected = registry.getUser(shop.getId().toString());
                if (connected != null && connected.getSessions().stream().anyMatch(session -> !session.getSubscriptions().isEmpty())) {
                    subscribed = true; break;
                }
                Thread.sleep(20);
            }
            assertTrue(subscribed, "The real inbox must be subscribed before uploading");
            var form = new LinkedMultiValueMap<String, Object>();
            form.add("receiverId", shop.getId().toString()); form.add("qrId", qr.getId().toString()); form.add("note", "Two copies");
            form.add("file", new ByteArrayResource("test document".getBytes()) {
                @Override public String getFilename() { return "test.txt"; }
            });
            var requestHeaders = new HttpHeaders(); requestHeaders.setContentType(MediaType.MULTIPART_FORM_DATA);
            var request = new HttpEntity<>(form, requestHeaders);
            var http = new RestTemplate();
            var result = http.postForEntity("http://127.0.0.1:" + port + "/docs/upload", request, JobResponse.class);
            assertEquals(HttpStatus.ACCEPTED, result.getStatusCode());
            assertNotNull(result.getBody());
            String message = messages.poll(5, TimeUnit.SECONDS);
            assertNotNull(message, "The browser's WebSocket must receive the file");
            assertTrue(message.contains(result.getBody().collectionCode()));
            assertTrue(message.contains("dGVzdCBkb2N1bWVudA=="));
            assertTrue(message.contains("Two copies"));

            shop.setAuthVersion(1); users.saveAndFlush(shop);
            var error = assertThrows(HttpStatusCodeException.class,
                () -> http.postForEntity("http://127.0.0.1:" + port + "/docs/upload", request, JobResponse.class));
            assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
            assertEquals(1, jobs.count());
        } finally {
            if (socket != null && socket.isConnected()) socket.disconnect();
            client.stop();
        }
    }
}
