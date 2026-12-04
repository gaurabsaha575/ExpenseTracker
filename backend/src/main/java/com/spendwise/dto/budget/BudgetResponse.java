package com.spendwise.dto.budget;

import com.spendwise.dto.category.CategoryResponse;

import java.math.BigDecimal;

public record BudgetResponse(
        Long id,
        CategoryResponse category,
        boolean overall,
        Integer budgetMonth,
        Integer budgetYear,
        BigDecimal amountLimit,
        BigDecimal spentAmount,
        BigDecimal remainingAmount,
        double percentageUsed,
        String alertLevel
) {}
