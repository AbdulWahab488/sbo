package com.sbo;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.Set;

@Configuration
class SecurityConfig {
    static final String CSP = "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; "
        + "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; "
        + "font-src 'self' https://cdn.jsdelivr.net https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; "
        + "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

    @Bean SecurityFilterChain chain(HttpSecurity http) throws Exception {
        http
            // CSRF defence: SameSite=Strict session cookie + every state-changing request must carry X-Requested-With (CsrfHeaderFilter).
            .csrf(c -> c.disable())
            .authorizeHttpRequests(a -> a.requestMatchers("/api/auth/login").permitAll().requestMatchers("/api/**").authenticated().anyRequest().permitAll())
            .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives(CSP)).frameOptions(f -> f.deny()).referrerPolicy(r -> r.policy(ReferrerPolicy.NO_REFERRER)))
            .addFilterBefore(new CsrfHeaderFilter(), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
    @Bean AuthenticationManager authenticationManager(AuthenticationConfiguration c) throws Exception { return c.getAuthenticationManager(); }
    @Bean UserDetailsService userDetailsService(Users users) {
        return u -> users.findByUsername(u).map(x -> User.withUsername(x.username).password(x.hash).roles("ADMIN").build()).orElseThrow(() -> new UsernameNotFoundException("unknown user"));
    }
}

class CsrfHeaderFilter extends OncePerRequestFilter {
    static final Set<String> SAFE = Set.of("GET", "HEAD", "OPTIONS");
    @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        if (!SAFE.contains(req.getMethod()) && req.getRequestURI().startsWith("/api/") && !"SBO".equals(req.getHeader("X-Requested-With"))) {
            res.setStatus(403); res.setContentType("application/json"); res.getWriter().write("{\"message\":\"Blocked request.\"}"); return;
        }
        chain.doFilter(req, res);
    }
}
