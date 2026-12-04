package com.spendwise.dto.income;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record IncomeRequest(
        @NotBlank(message = "Income source is required")
        @Size(max = 120, message = "Source must not exceed 120 characters")
        String source,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than zero")
        BigDecimal amount,

        @NotNull(message = "Income date is required")
        LocalDate incomeDate,

        boolean recurring,

        @Size(max = 500, message = "Notes must not exceed 500 characters")
        String notes
) {}
