package com.spendwise.dto.analytics;

import java.math.BigDecimal;
import java.util.List;

public record ReportsResponse(
        List<TrendPoint> dailyTrend,
        List<TrendPoint> weeklyTrend,
        List<MonthlyComparisonPoint> monthlyComparison,
        List<DashboardResponse.CategoryBreakdownItem> categoryBreakdown,
        List<PaymentMethodBreakdownItem> paymentMethodBreakdown
) {
    public record TrendPoint(
            String label,
            BigDecimal expense,
            BigDecimal income
    ) {}

    public record MonthlyComparisonPoint(
            String monthLabel,
            BigDecimal income,
            BigDecimal expense,
            BigDecimal savings
    ) {}

    public record PaymentMethodBreakdownItem(
            String paymentMethod,
            BigDecimal amount,
            long count,
            double percentage
    ) {}
}
