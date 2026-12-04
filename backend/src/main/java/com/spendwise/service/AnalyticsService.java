package com.spendwise.service;

import com.spendwise.dto.analytics.DashboardResponse;
import com.spendwise.dto.analytics.ReportsResponse;

public interface AnalyticsService {
    DashboardResponse getDashboard(Long userId, int month, int year);
    ReportsResponse getReports(Long userId, int months);
}
