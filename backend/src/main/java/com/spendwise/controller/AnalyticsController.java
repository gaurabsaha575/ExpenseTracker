package com.spendwise.controller;

import com.spendwise.dto.analytics.DashboardResponse;
import com.spendwise.dto.analytics.ReportsResponse;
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
@Tag(name = "Dashboard & Analytics", description = "Dashboard summary, spending trends, and monthly reports")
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
}
