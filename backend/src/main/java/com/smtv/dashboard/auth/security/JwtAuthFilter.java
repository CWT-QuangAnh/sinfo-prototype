package com.smtv.dashboard.auth.security;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.auth.jwt.JwtService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * Reads a {@code Bearer} access token from the {@code Authorization} header, validates it
 * via {@link JwtService}, and populates the {@link SecurityContextHolder} with the parsed
 * {@link JwtClaims} as the authentication principal.
 *
 * <p>Invalid/expired/missing tokens are intentionally NOT rejected here: the filter simply
 * leaves the context unauthenticated and lets the chain proceed. The downstream authorization
 * rules ({@code anyRequest().authenticated()}) then decide, and the configured
 * {@code AuthenticationEntryPoint} renders the 401 envelope. This keeps a single, consistent
 * place for the 401 response shape.
 */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthFilter.class);
    private final JwtService jwt;
    private final PermissionResolver permissions;

    public JwtAuthFilter(JwtService jwt, PermissionResolver permissions) {
        this.jwt = jwt;
        this.permissions = permissions;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            try {
                JwtClaims claims = jwt.parseAccessToken(token);
                // ROLE_* giữ nguyên (endpoint sửa phân quyền còn dùng); PERM_* là lớp phân quyền
                // theo hành động, resolve mỗi request nên một thay đổi ma trận có hiệu lực ngay
                // với token đang lưu hành.
                List<SimpleGrantedAuthority> authorities = new ArrayList<>();
                authorities.add(new SimpleGrantedAuthority("ROLE_" + claims.role()));
                permissions.forRole(claims.role())
                    .forEach(code -> authorities.add(
                        new SimpleGrantedAuthority(PermissionResolver.PREFIX + code)));
                var auth = new UsernamePasswordAuthenticationToken(claims, null, authorities);
                SecurityContextHolder.getContext().setAuthentication(auth);
            } catch (io.jsonwebtoken.ExpiredJwtException e) {
                // Benign and routine: an expired token simply means the client should refresh.
                log.debug("Expired JWT: {}", e.getMessage());
            } catch (Exception e) {
                // Signature/format failures are security-relevant (tampering/forgery attempts):
                // log at WARN so they are visible in production, where DEBUG is off.
                log.warn("Rejected invalid JWT ({}): {}", e.getClass().getSimpleName(), e.getMessage());
            }
        }
        chain.doFilter(req, res);
    }
}
