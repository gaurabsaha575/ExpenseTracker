package com.spendwise.service;

import com.spendwise.config.JwtProperties;
import com.spendwise.dto.auth.*;
import com.spendwise.dto.user.UserResponse;
import com.spendwise.entity.PasswordResetToken;
import com.spendwise.entity.RefreshToken;
import com.spendwise.entity.Role;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.DuplicateResourceException;
import com.spendwise.exception.UnauthorizedException;
import com.spendwise.mapper.UserMapper;
import com.spendwise.repository.PasswordResetTokenRepository;
import com.spendwise.repository.RefreshTokenRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.security.JwtService;
import com.spendwise.service.impl.AuthServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceImplTest {

    @Mock private UserRepository userRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtService jwtService;
    @Mock private JwtProperties jwtProperties;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private UserMapper userMapper;

    @InjectMocks
    private AuthServiceImpl authService;

    private User user;
    private UserResponse userResponse;

    @BeforeEach
    void setUp() {
        user = User.builder()
                .id(1L)
                .fullName("Priya Patel")
                .email("priya@college.edu")
                .passwordHash("hashed")
                .role(Role.USER)
                .currency("INR")
                .build();

        userResponse = new UserResponse(
                1L, "Priya Patel", "priya@college.edu", "SWID-TEST12", Role.USER, "INR",
                "system", BigDecimal.ZERO, BigDecimal.ZERO, false, LocalDateTime.now()
        );
    }

    @Test
    void register_Success() {
        RegisterRequest req = new RegisterRequest("Priya Patel", "priya@college.edu", "Password123", "INR");
        when(userRepository.existsByEmailIgnoreCase("priya@college.edu")).thenReturn(false);
        when(passwordEncoder.encode("Password123")).thenReturn("hashed");
        when(userRepository.save(any(User.class))).thenReturn(user);
        when(jwtService.generateAccessToken(any())).thenReturn("jwt-token");
        when(jwtProperties.getAccessExpirationMs()).thenReturn(900000L);
        when(jwtProperties.getRefreshExpirationMs()).thenReturn(604800000L);
        when(userMapper.toResponse(user)).thenReturn(userResponse);

        AuthResponse response = authService.register(req);

        assertThat(response.accessToken()).isEqualTo("jwt-token");
        assertThat(response.user().email()).isEqualTo("priya@college.edu");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    void register_DuplicateEmail_ThrowsConflict() {
        RegisterRequest req = new RegisterRequest("Priya Patel", "priya@college.edu", "Password123", "INR");
        when(userRepository.existsByEmailIgnoreCase("priya@college.edu")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(req))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void refresh_RevokedToken_ThrowsUnauthorized() {
        RefreshToken token = RefreshToken.builder()
                .token("old-token")
                .user(user)
                .revoked(true)
                .expiresAt(LocalDateTime.now().plusDays(1))
                .build();
        when(refreshTokenRepository.findByToken("old-token")).thenReturn(Optional.of(token));

        assertThatThrownBy(() -> authService.refresh(new RefreshTokenRequest("old-token")))
                .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void resetPassword_ValidToken_UpdatesPassword() {
        PasswordResetToken resetToken = PasswordResetToken.builder()
                .token("reset-123")
                .user(user)
                .used(false)
                .expiresAt(LocalDateTime.now().plusMinutes(15))
                .build();
        when(passwordResetTokenRepository.findByToken("reset-123")).thenReturn(Optional.of(resetToken));
        when(passwordEncoder.encode("NewPass123")).thenReturn("new-hash");

        MessageResponse resp = authService.resetPassword(new ResetPasswordRequest("reset-123", "NewPass123"));

        assertThat(resp.message()).contains("successfully");
        assertThat(resetToken.isUsed()).isTrue();
        verify(refreshTokenRepository).revokeAllByUser(user);
    }

    @Test
    void resetPassword_ExpiredToken_ThrowsBadRequest() {
        PasswordResetToken resetToken = PasswordResetToken.builder()
                .token("expired")
                .user(user)
                .used(false)
                .expiresAt(LocalDateTime.now().minusMinutes(1))
                .build();
        when(passwordResetTokenRepository.findByToken("expired")).thenReturn(Optional.of(resetToken));

        assertThatThrownBy(() -> authService.resetPassword(new ResetPasswordRequest("expired", "NewPass123")))
                .isInstanceOf(BadRequestException.class);
    }
}
