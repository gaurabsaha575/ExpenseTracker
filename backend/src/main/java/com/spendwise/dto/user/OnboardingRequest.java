package com.spendwise.dto.user;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record OnboardingRequest(
        @NotNull(message = "Monthly allowance is required")
        @DecimalMin(value = "0.0", message = "Monthly allowance must be non-negative")
        BigDecimal monthlyAllowance,

        @NotNull(message = "Overall monthly budget is required")
        @DecimalMin(value = "0.0", message = "Monthly budget must be non-negative")
        BigDecimal overallMonthlyBudget,

        @NotBlank(message = "Currency is required")
        String currency
) {}
