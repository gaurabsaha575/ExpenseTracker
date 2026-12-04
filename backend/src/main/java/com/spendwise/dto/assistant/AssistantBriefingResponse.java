package com.spendwise.dto.assistant;

import java.math.BigDecimal;
import java.util.List;

public record AssistantBriefingResponse(
        String spokenText,
        String displayText,
        String lang,
        BigDecimal currentMonthSpent,
        BigDecimal previousMonthSpent,
        double spentChangePercent,
        BigDecimal overallBudgetLimit,
        double overallBudgetUsedPercent,
        boolean anyBudgetExceeded,
        List<String> exceededCategories,
        List<String> warningCategories
) {}
