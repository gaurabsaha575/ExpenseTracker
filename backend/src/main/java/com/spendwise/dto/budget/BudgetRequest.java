package com.spendwise.dto.budget;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;

public record BudgetRequest(
        Long categoryId,

        @NotNull(message = "Month is required")
        @Min(value = 1, message = "Month must be between 1 and 12")
        @Max(value = 12, message = "Month must be between 1 and 12")
        Integer budgetMonth,

        @NotNull(message = "Year is required")
        @Min(value = 2000, message = "Invalid year")
        @Max(value = 2100, message = "Invalid year")
        Integer budgetYear,

        @NotNull(message = "Budget limit is required")
        @DecimalMin(value = "1.00", message = "Budget limit must be at least 1.00")
        BigDecimal amountLimit
) {}
