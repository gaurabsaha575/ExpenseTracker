package com.spendwise.dto.analytics;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RunwayForecastResponse(
        LocalDate predictedZeroDate,
        int daysOfRunway,
        int daysLeftInMonth,
        boolean alertTriggered,
        BigDecimal avgDailySpend,
        BigDecimal currentBalance,
        List<ForecastPoint> forecastPoints
) {
    public record ForecastPoint(
            String label,
            BigDecimal projectedBalance
    ) {}
}
