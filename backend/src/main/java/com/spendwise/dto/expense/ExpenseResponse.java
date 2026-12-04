package com.spendwise.dto.expense;

import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.entity.PaymentMethod;
import com.spendwise.entity.RecurringFrequency;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record ExpenseResponse(
        Long id,
        String title,
        BigDecimal amount,
        LocalDate expenseDate,
        PaymentMethod paymentMethod,
        String notes,
        String receiptTag,
        boolean recurring,
        RecurringFrequency recurringFrequency,
        LocalDate nextDueDate,
        CategoryResponse category,
        LocalDateTime createdAt
) {}
