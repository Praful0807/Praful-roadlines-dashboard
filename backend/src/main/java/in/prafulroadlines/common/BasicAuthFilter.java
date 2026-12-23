package in.prafulroadlines.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** One shared login for every /api request. Startup fails if APP_PASSWORD is not set. */
@Component
public class BasicAuthFilter extends OncePerRequestFilter {
    private final byte[] expected;

    public BasicAuthFilter(@Value("${APP_USER:admin}") String user, @Value("${APP_PASSWORD}") String password) {
        if (password.isBlank()) throw new IllegalStateException("APP_PASSWORD must not be blank");
        expected = ("Basic " + Base64.getEncoder().encodeToString((user + ":" + password).getBytes(StandardCharsets.UTF_8))).getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getRequestURI().startsWith("/actuator/health");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        String given = request.getHeader("Authorization");
        if (given != null && MessageDigest.isEqual(expected, given.getBytes(StandardCharsets.UTF_8))) {
            chain.doFilter(request, response);
            return;
        }
        response.setHeader("WWW-Authenticate", "Basic realm=\"Praful Roadlines\"");
        response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
    }
}
