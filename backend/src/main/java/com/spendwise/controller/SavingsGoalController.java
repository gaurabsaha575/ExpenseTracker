package com.spendwise.controller;

import com.spendwise.service.SavingsGoalService;
import com.spendwise.service.SavingsGoalService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/goals")
@RequiredArgsConstructor
@Tag(name = "Savings Goals", description = "Create savings goals, track progress, and calculate required monthly contributions")
public class SavingsGoalController {

    private final SavingsGoalService goalService;

    @GetMapping
    @Operation(summary = "List user's savings goals")
    public ResponseEntity<List<GoalResponse>> list() {
        return ResponseEntity.ok(goalService.listGoals(SecurityUtils.getCurrentUserId()));
    }

    @PostMapping
    @Operation(summary = "Create a new savings goal")
    public ResponseEntity<GoalResponse> create(@RequestBody CreateGoalRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(goalService.createGoal(SecurityUtils.getCurrentUserId(), req));
    }

    @PostMapping("/{goalId}/contribute")
    @Operation(summary = "Add a contribution to a savings goal")
    public ResponseEntity<GoalResponse> contribute(@PathVariable Long goalId, @RequestBody ContributeRequest req) {
        return ResponseEntity.ok(goalService.contribute(SecurityUtils.getCurrentUserId(), goalId, req.amount()));
    }

    @DeleteMapping("/{goalId}")
    @Operation(summary = "Delete a savings goal")
    public ResponseEntity<Void> delete(@PathVariable Long goalId) {
        goalService.deleteGoal(SecurityUtils.getCurrentUserId(), goalId);
        return ResponseEntity.noContent().build();
    }
}
