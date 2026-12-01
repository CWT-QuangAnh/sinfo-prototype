package com.smtv.dashboard.dkmt.kiza;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import java.util.Map;

/** Reads latest {@code t}/{@code h} telemetry for a device from Kiza (Kizai IOT, ThingsBoard-style).
 *  Holds an in-memory JWT, logging in lazily and re-logging in exactly once on a 401. Not built
 *  unless {@code smtv.dkmt.kiza.enabled=true} (see {@link KizaClientConfig}). */
public class KizaClient {

    private static final Logger log = LoggerFactory.getLogger(KizaClient.class);

    private final RestClient http;
    private final KizaProperties props;
    private volatile String token;

    public KizaClient(RestClient http, KizaProperties props) {
        this.http = http;
        this.props = props;
    }

    /** Fetch the newest {@code t}/{@code h} for {@code deviceId}. Either field may be null when no
     *  datapoint exists in the lookback window. Throws on unrecoverable transport/auth failure —
     *  the caller (scheduler) catches per device. */
    public KizaReading latest(String deviceId) {
        try {
            return read(deviceId, ensureToken());
        } catch (Unauthorized e) {
            log.info("Kiza token rejected for device {}, re-authenticating", deviceId);
            token = null;
            return read(deviceId, ensureToken());
        }
    }

    private synchronized String ensureToken() {
        if (token == null) token = login();
        return token;
    }

    private String login() {
        JsonNode body = http.post()
            .uri("/api/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("username", props.username(), "password", props.password()))
            .retrieve()
            .body(JsonNode.class);
        if (body == null || body.path("token").asText(null) == null) {
            throw new IllegalStateException("Kiza login returned no token");
        }
        return body.get("token").asText();
    }

    private KizaReading read(String deviceId, String jwt) {
        long now = System.currentTimeMillis();
        long start = now - props.lookbackSeconds() * 1000L;
        JsonNode body = http.get()
            .uri(uri -> uri.path("/api/plugins/telemetry/DEVICE/{id}/values/timeseries")
                .queryParam("keys", "t,h")
                .queryParam("startTs", start)
                .queryParam("endTs", now)
                .queryParam("limit", 1)
                .queryParam("orderBy", "DESC")
                .queryParam("agg", "NONE")
                .build(deviceId))
            .header("X-Authorization", "Bearer " + jwt)
            .accept(MediaType.APPLICATION_JSON)
            .retrieve()
            .onStatus(HttpStatusCode::is4xxClientError, (req, res) -> {
                if (res.getStatusCode().value() == 401) throw new Unauthorized();
                throw new IllegalStateException("Kiza telemetry HTTP " + res.getStatusCode());
            })
            .body(JsonNode.class);
        return new KizaReading(newest(body, "t"), round2(newest(body, "h")));
    }

    /** Newest value for {@code key} (response is orderBy=DESC, so index 0 is newest), or null. */
    private static Double newest(JsonNode body, String key) {
        if (body == null) return null;
        JsonNode arr = body.path(key);
        if (!arr.isArray() || arr.isEmpty()) return null;
        String raw = arr.get(0).path("value").asText(null);
        if (raw == null) return null;
        try {
            return Double.parseDouble(raw);
        } catch (NumberFormatException e) {
            log.warn("Kiza non-numeric {} value '{}'", key, raw);
            return null;
        }
    }

    /** Keep humidity at most 2 decimal places; null stays null. */
    private static Double round2(Double v) {
        return v == null ? null : Math.round(v * 100.0) / 100.0;
    }

    /** Internal signal that the JWT was rejected, to drive a single re-login. */
    private static final class Unauthorized extends RuntimeException {}
}
