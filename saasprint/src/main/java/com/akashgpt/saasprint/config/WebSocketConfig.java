package com.akashgpt.saasprint.config;

import com.akashgpt.saasprint.model.db.User;
import com.akashgpt.saasprint.repository.UserRepo;
import com.akashgpt.saasprint.service.JwtService;
import io.jsonwebtoken.JwtException;
import java.security.Principal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    public record ShopSession(java.util.UUID id, int version, java.time.Instant expiresAt) implements Principal {
        @Override public String getName() { return id.toString(); }
        public boolean isCurrent(User user) {
            return user != null && id.equals(user.getId()) && expiresAt.isAfter(java.time.Instant.now())
                && version == (user.getAuthVersion() == null ? 0 : user.getAuthVersion());
        }
    }

    private final java.util.Map<String, ShopSession> sessions = new java.util.concurrent.ConcurrentHashMap<>();

    private final JwtService jwtService;
    private final UserRepo userRepo;

    @Value("${app.cors.allowed-origins:http://localhost:3000}")
    private String allowedOrigins;

    public WebSocketConfig(JwtService jwtService, UserRepo userRepo) {
        this.jwtService = jwtService;
        this.userRepo = userRepo;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");
        registry.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor headers = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (headers == null || headers.getCommand() == null) return message;

                switch (headers.getCommand()) {
                    case CONNECT, STOMP -> {
                        ShopSession principal = authenticate(headers.getFirstNativeHeader("Authorization"));
                        headers.setUser(principal);
                        if (headers.getSessionId() != null) sessions.put(headers.getSessionId(), principal);
                        headers.removeNativeHeader("Authorization");
                    }
                    case SUBSCRIBE -> {
                        Principal shop = headers.getUser();
                        if (shop == null || !("/topic/user/" + shop.getName()).equals(headers.getDestination())) {
                            throw new AccessDeniedException("Inbox subscription denied");
                        }
                    }
                    case UNSUBSCRIBE -> { }
                    case DISCONNECT -> { if (headers.getSessionId() != null) sessions.remove(headers.getSessionId()); }
                    default -> throw new AccessDeniedException("Unsupported inbox command");
                }
                return message;
            }
        });
    }

    @org.springframework.context.event.EventListener
    public void disconnected(org.springframework.web.socket.messaging.SessionDisconnectEvent event) {
        sessions.remove(event.getSessionId());
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override public Message<?> preSend(Message<?> message, MessageChannel channel) {
                var headers = StompHeaderAccessor.wrap(message);
                if (headers.getMessageType() != org.springframework.messaging.simp.SimpMessageType.MESSAGE) return message;
                ShopSession session = headers.getSessionId() == null ? null : sessions.get(headers.getSessionId());
                if (session == null || !session.isCurrent(userRepo.findById(session.id()).orElse(null))) return null;
                return message;
            }
        });
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration
                .setMessageSizeLimit(15 * 1024 * 1024)
                .setSendBufferSizeLimit(32 * 1024 * 1024)
                .setSendTimeLimit(60_000);
    }

    private ShopSession authenticate(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new AccessDeniedException("Inbox authentication required");
        }
        try {
            String username = jwtService.extractUserName(authorization.substring(7));
            User shop = userRepo.findByUsername(username);
            if (shop != null && jwtService.hasVersion(authorization.substring(7),
                    shop.getAuthVersion() == null ? 0 : shop.getAuthVersion())) {
                return new ShopSession(shop.getId(), shop.getAuthVersion() == null ? 0 : shop.getAuthVersion(),
                    jwtService.expiresAt(authorization.substring(7)));
            }
        } catch (JwtException | IllegalArgumentException ex) {
            throw new AccessDeniedException("Invalid inbox credentials");
        }
        throw new AccessDeniedException("Invalid inbox credentials");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        String[] origins = allowedOrigins.split(",");
        for (int i = 0; i < origins.length; i++) {
            origins[i] = origins[i].trim();
        }
        registry.addEndpoint("/ws")
                .setAllowedOrigins(origins)
                .withSockJS();
    }
}
