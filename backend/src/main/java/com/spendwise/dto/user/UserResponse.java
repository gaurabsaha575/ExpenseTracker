package com.spendwise.dto.user;

import com.spendwise.entity.Role;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record UserResponse(
        Long id,
        String fullName,
        String email,
        String userCode,
        Role role,
        String currency,
        String themePreference,
        BigDecimal monthlyAllowance,
        BigDecimal overallMonthlyBudget,
        boolean onboardingCompleted,
        LocalDateTime createdAt
) {}
