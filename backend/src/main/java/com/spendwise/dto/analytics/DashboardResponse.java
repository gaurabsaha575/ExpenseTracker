package com.spendwise.dto.analytics;

import com.spendwise.dto.budget.BudgetResponse;
import com.spendwise.dto.expense.ExpenseResponse;

import java.math.BigDecimal;
import java.util.List;

public record DashboardResponse(
        int month,
        int year,
        BigDecimal totalSpent,
        BigDecimal totalIncome,
        BigDecimal remainingBalance,
        BigDecimal savings,
        double savingsRate,
        BigDecimal overallBudgetLimit,
        double overallBudgetUsedPercent,
        double spentChangePercent,
        CategoryBreakdownItem topCategory,
        List<SpendingTrendPoint> spendingTrend,
        List<CategoryBreakdownItem> categoryBreakdown,
        List<BudgetResponse> budgetAlerts,
        List<ExpenseResponse> recentTransactions
) {
    public record CategoryBreakdownItem(
            Long categoryId,
            String categoryName,
            String color,
            String icon,
            BigDecimal amount,
            double percentage
    ) {}

    public record SpendingTrendPoint(
            String label,
            BigDecimal amount
    ) {}
}
