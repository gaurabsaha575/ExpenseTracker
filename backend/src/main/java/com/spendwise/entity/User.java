package com.spendwise.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "full_name", nullable = false, length = 100)
    private String fullName;

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private Role role = Role.USER;

    @Column(nullable = false, length = 10)
    @Builder.Default
    private String currency = "INR";

    @Column(name = "theme_preference", nullable = false, length = 20)
    @Builder.Default
    private String themePreference = "system";

    @Column(name = "monthly_allowance", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal monthlyAllowance = BigDecimal.ZERO;

    @Column(name = "overall_monthly_budget", nullable = false, precision = 12, scale = 2)
    @Builder.Default
    private BigDecimal overallMonthlyBudget = BigDecimal.ZERO;

    @Column(name = "onboarding_completed", nullable = false)
    @Builder.Default
    private boolean onboardingCompleted = false;

    @Column(name = "invite_code", length = 16)
    private String inviteCode;

    @Column(name = "upi_id", length = 100)
    private String upiId;

    @Column(name = "user_code", unique = true, length = 12)
    private String userCode;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
