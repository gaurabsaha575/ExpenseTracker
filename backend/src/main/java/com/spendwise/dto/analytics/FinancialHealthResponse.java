package com.spendwise.dto.analytics;

import java.util.List;

public record FinancialHealthResponse(
        int score,
        String grade,
        int savingsScore,
        int budgetAdherenceScore,
        int consistencyScore,
        int emergencyBufferScore,
        List<String> tips
) {}
