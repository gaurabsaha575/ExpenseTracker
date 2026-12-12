package com.spendwise.dto.analytics;

import java.math.BigDecimal;

public record SafeToSpendResponse(
        BigDecimal dailyLimit,
        BigDecimal remainingBalance,
        BigDecimal upcomingRecurringBills,
        BigDecimal spentToday,
        BigDecimal remainingToday,
        int daysUntilNextAllowance,
        String status
) {}
