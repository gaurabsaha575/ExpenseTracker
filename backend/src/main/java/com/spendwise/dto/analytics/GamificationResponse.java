package com.spendwise.dto.analytics;

import java.math.BigDecimal;
import java.util.List;

public record GamificationResponse(
        int currentStreakDays,
        int noSpendDaysThisMonth,
        int totalTransactionsThisMonth,
        BigDecimal savedThisMonth,
        BigDecimal monthlyChallengeTarget,
        double challengeProgressPercent,
        List<BadgeItem> badges
) {
    public record BadgeItem(
            String id,
            String name,
            String description,
            boolean unlocked
    ) {}
}
