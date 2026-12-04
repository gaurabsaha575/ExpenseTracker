package com.spendwise.service;

import com.spendwise.dto.budget.BudgetRequest;
import com.spendwise.dto.budget.BudgetResponse;

import java.util.List;

public interface BudgetService {
    List<BudgetResponse> getBudgetsForMonth(Long userId, int month, int year);
    BudgetResponse upsertBudget(Long userId, BudgetRequest request);
    BudgetResponse updateBudget(Long userId, Long budgetId, BudgetRequest request);
    void deleteBudget(Long userId, Long budgetId);
}
