package com.akashgpt.saasprint.service;

import com.akashgpt.saasprint.model.UserPrincipal;
import com.akashgpt.saasprint.model.db.User;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {
    private final JwtService jwt = new JwtService("test-signing-key-with-at-least-32-characters");

    private UserPrincipal principal(String username, Integer version) {
        var user = new User();
        user.setUsername(username); user.setPassword("unused"); user.setAuthVersion(version);
        return new UserPrincipal(user);
    }

    @Test void secretShorterThanThirtyTwoBytesIsRejected() {
        assertThrows(IllegalStateException.class, () -> new JwtService("too-short"));
    }

    @Test void tokenCarriesUsernameVersionAndThreeHourExpiry() {
        String token = jwt.generateToken("shop-a", 3);
        assertEquals("shop-a", jwt.extractUserName(token));
        assertTrue(jwt.hasVersion(token, 3));
        assertFalse(jwt.hasVersion(token, 2));
        long seconds = jwt.expiresAt(token).getEpochSecond() - java.time.Instant.now().getEpochSecond();
        assertTrue(seconds > 3 * 3600 - 60 && seconds <= 3 * 3600);
    }

    @Test void tokenWithoutExplicitVersionIsVersionZero() {
        assertTrue(jwt.hasVersion(jwt.generateToken("shop-a"), 0));
    }

    @Test void validateTokenChecksUsernameAndAuthVersion() {
        String token = jwt.generateToken("shop-a", 1);
        assertTrue(jwt.validateToken(token, principal("shop-a", 1)));
        assertFalse(jwt.validateToken(token, principal("shop-a", 2)));
        assertFalse(jwt.validateToken(token, principal("shop-a", null)));
        assertFalse(jwt.validateToken(token, principal("shop-b", 1)));
        assertTrue(jwt.validateToken(jwt.generateToken("shop-a"), principal("shop-a", null)));
    }

    @Test void tamperedOrForeignSignedTokenIsRejected() {
        String token = jwt.generateToken("shop-a", 0);
        assertThrows(JwtException.class, () -> jwt.extractUserName(token + "x"));
        var other = new JwtService("another-test-signing-key-with-32-chars!");
        assertThrows(JwtException.class, () -> jwt.extractUserName(other.generateToken("shop-a")));
    }
}
