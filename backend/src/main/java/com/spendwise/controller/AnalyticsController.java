package com.spendwise.controller;

import com.spendwise.dto.analytics.*;
import com.spendwise.service.AnalyticsService;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/analytics")
@RequiredArgsConstructor
@Tag(name = "Dashboard & Analytics", description = "Dashboard summary, safe-to-spend, runway forecast, health score, wrapped, and gamification")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get dashboard metrics, trends, alerts, and recent transactions")
    public ResponseEntity<DashboardResponse> getDashboard(
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year
    ) {
        LocalDate now = LocalDate.now();
        int m = month != null ? month : now.getMonthValue();
        int y = year != null ? year : now.getYear();
        return ResponseEntity.ok(analyticsService.getDashboard(SecurityUtils.getCurrentUserId(), m, y));
    }

    @GetMapping("/reports")
    @Operation(summary = "Get daily, weekly, and monthly analytics reports")
    public ResponseEntity<ReportsResponse> getReports(
            @RequestParam(defaultValue = "6") int months
    ) {
        return ResponseEntity.ok(analyticsService.getReports(SecurityUtils.getCurrentUserId(), months));
    }

    @GetMapping("/safe-to-spend")
    @Operation(summary = "Get today's safe daily spending limit")
    public ResponseEntity<SafeToSpendResponse> getSafeToSpend() {
        return ResponseEntity.ok(analyticsService.getSafeToSpend(SecurityUtils.getCurrentUserId()));
    }

    @GetMapping("/runway")
    @Operation(summary = "Predict balance zero date using weighted moving average and linear regression")
    public ResponseEntity<RunwayForecastResponse> getRunwayForecast() {
        return ResponseEntity.ok(analyticsService.getRunwayForecast(SecurityUtils.getCurrentUserId()));
    }

    @GetMapping("/health-score")
    @Operation(summary = "Get 0-100 financial health score and 3 personalized tips")
    public ResponseEntity<FinancialHealthResponse> getHealthScore() {
        return ResponseEntity.ok(analyticsService.getHealthScore(SecurityUtils.getCurrentUserId()));
    }

    @GetMapping("/wrapped")
    @Operation(summary = "Get monthly SpendWise Wrapped summary")
    public ResponseEntity<WrappedResponse> getWrapped(
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year
    ) {
        LocalDate now = LocalDate.now();
        int m = month != null ? month : now.getMonthValue();
        int y = year != null ? year : now.getYear();
        return ResponseEntity.ok(analyticsService.getWrapped(SecurityUtils.getCurrentUserId(), m, y));
    }

    @GetMapping("/gamification")
    @Operation(summary = "Get streaks, no-spend days, badges, and monthly saving challenge")
    public ResponseEntity<GamificationResponse> getGamification() {
        return ResponseEntity.ok(analyticsService.getGamification(SecurityUtils.getCurrentUserId()));
    }
}
