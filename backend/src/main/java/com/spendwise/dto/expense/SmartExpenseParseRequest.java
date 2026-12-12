package com.spendwise.dto.expense;

import jakarta.validation.constraints.NotBlank;

public record SmartExpenseParseRequest(
        @NotBlank(message = "Text is required")
        String text
) {}
