package com.spendwise.dto.assistant;

import java.math.BigDecimal;
import java.util.List;

public record AssistantBriefingResponse(
        String spokenText,
        String displayText,
        String openingGreetingText,
        String lang,
        BigDecimal todaySpent,
        int todayCount,
        BigDecimal currentMonthSpent,
        BigDecimal previousMonthSpent,
        double spentChangePercent,
        BigDecimal overallBudgetLimit,
        BigDecimal remainingBudget,
        double overallBudgetUsedPercent,
        boolean anyBudgetExceeded,
        List<String> exceededCategories,
        List<String> warningCategories
) {}
