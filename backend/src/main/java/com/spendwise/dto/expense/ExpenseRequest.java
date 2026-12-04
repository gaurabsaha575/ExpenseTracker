package com.spendwise.dto.expense;

import com.spendwise.entity.PaymentMethod;
import com.spendwise.entity.RecurringFrequency;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ExpenseRequest(
        @NotNull(message = "Category is required")
        Long categoryId,

        @NotBlank(message = "Title is required")
        @Size(max = 150, message = "Title must not exceed 150 characters")
        String title,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than zero")
        BigDecimal amount,

        @NotNull(message = "Expense date is required")
        LocalDate expenseDate,

        @NotNull(message = "Payment method is required")
        PaymentMethod paymentMethod,

        @Size(max = 500, message = "Notes must not exceed 500 characters")
        String notes,

        @Size(max = 100, message = "Receipt tag must not exceed 100 characters")
        String receiptTag,

        boolean recurring,

        RecurringFrequency recurringFrequency,

        LocalDate nextDueDate
) {}
