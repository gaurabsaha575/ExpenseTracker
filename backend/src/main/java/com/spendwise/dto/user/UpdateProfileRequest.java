package com.spendwise.dto.user;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateProfileRequest(
        @NotBlank(message = "Full name is required")
        @Size(min = 2, max = 100, message = "Full name must be between 2 and 100 characters")
        String fullName,

        @NotBlank(message = "Currency is required")
        @Size(min = 3, max = 10, message = "Invalid currency code")
        String currency,

        @NotBlank(message = "Theme preference is required")
        String themePreference,

        @DecimalMin(value = "0.0", message = "Monthly allowance must be non-negative")
        BigDecimal monthlyAllowance,

        @DecimalMin(value = "0.0", message = "Overall monthly budget must be non-negative")
        BigDecimal overallMonthlyBudget
) {}
