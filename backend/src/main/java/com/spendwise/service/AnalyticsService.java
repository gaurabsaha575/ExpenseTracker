package com.spendwise.service;

import com.spendwise.dto.analytics.*;

public interface AnalyticsService {
    DashboardResponse getDashboard(Long userId, int month, int year);
    ReportsResponse getReports(Long userId, int months);
    SafeToSpendResponse getSafeToSpend(Long userId);
    RunwayForecastResponse getRunwayForecast(Long userId);
    FinancialHealthResponse getHealthScore(Long userId);
    WrappedResponse getWrapped(Long userId, int month, int year);
    GamificationResponse getGamification(Long userId);
}
