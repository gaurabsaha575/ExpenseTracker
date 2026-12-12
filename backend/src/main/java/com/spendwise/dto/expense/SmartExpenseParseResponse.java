package com.spendwise.dto.expense;

import com.spendwise.entity.PaymentMethod;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SmartExpenseParseResponse(
        BigDecimal amount,
        String title,
        Long categoryId,
        String categoryName,
        PaymentMethod paymentMethod,
        LocalDate expenseDate,
        double confidence,
        String parserSource
) {}
