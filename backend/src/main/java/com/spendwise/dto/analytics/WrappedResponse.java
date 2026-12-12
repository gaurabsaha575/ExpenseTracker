package com.spendwise.dto.analytics;

import java.math.BigDecimal;

public record WrappedResponse(
        String monthLabel,
        BigDecimal totalSpent,
        BigDecimal totalIncome,
        BigDecimal totalSaved,
        double savingsRate,
        String topCategoryName,
        BigDecimal topCategoryAmount,
        String biggestExpenseTitle,
        BigDecimal biggestExpenseAmount,
        int noSpendDays,
        int totalTransactions,
        String topPaymentMethod
) {}
