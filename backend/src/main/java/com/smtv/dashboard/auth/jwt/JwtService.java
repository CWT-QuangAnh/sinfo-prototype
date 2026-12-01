package com.smtv.dashboard.auth.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    private final SecretKey signingKey;
    private final Duration accessExpire;

    public JwtService(
        @Value("${smtv.jwt.secret}") String secret,
        @Value("${smtv.jwt.access-expire-seconds}") long accessExpireSec
    ) {
        if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT secret must be at least 256-bit (32 bytes)");
        }
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.accessExpire = Duration.ofSeconds(accessExpireSec);
    }

    public String issueAccessToken(JwtClaims claims) {
        Instant now = Instant.now();
        return Jwts.builder()
            .issuer("smtv-qc-dashboard")
            .subject(String.valueOf(claims.userId()))
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(accessExpire)))
            .id(UUID.randomUUID().toString())
            .claim("username", claims.username())
            .claim("fullName", claims.fullName())
            .claim("role", claims.role())
            .claim("locale", claims.locale())
            .signWith(signingKey)
            .compact();
    }

    public JwtClaims parseAccessToken(String token) {
        Claims c = Jwts.parser()
            .verifyWith(signingKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();
        return new JwtClaims(
            Long.parseLong(c.getSubject()),
            c.get("username", String.class),
            c.get("fullName", String.class),
            c.get("role", String.class),
            c.get("locale", String.class)
        );
    }

    public long accessExpireSeconds() {
        return accessExpire.toSeconds();
    }
}
