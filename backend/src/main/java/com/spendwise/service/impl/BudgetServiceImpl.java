package com.spendwise.service.impl;

import com.spendwise.dto.budget.BudgetRequest;
import com.spendwise.dto.budget.BudgetResponse;
import com.spendwise.entity.Budget;
import com.spendwise.entity.Category;
import com.spendwise.entity.User;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.CategoryMapper;
import com.spendwise.repository.BudgetRepository;
import com.spendwise.repository.CategoryRepository;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.BudgetService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class BudgetServiceImpl implements BudgetService {

    private final BudgetRepository budgetRepository;
    private final CategoryRepository categoryRepository;
    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;
    private final CategoryMapper categoryMapper;

    @Override
    @Transactional(readOnly = true)
    public List<BudgetResponse> getBudgetsForMonth(Long userId, int month, int year) {
        LocalDate start = LocalDate.of(year, month, 1);
        LocalDate end = start.withDayOfMonth(start.lengthOfMonth());

        return budgetRepository.findByUserIdAndBudgetYearAndBudgetMonth(userId, year, month)
                .stream()
                .map(b -> toBudgetResponse(b, userId, start, end))
                .sorted(Comparator.comparing(BudgetResponse::overall).reversed()
                        .thenComparing(b -> b.category() != null ? b.category().name() : ""))
                .toList();
    }

    @Override
    @Transactional
    public BudgetResponse upsertBudget(Long userId, BudgetRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Budget budget;
        if (request.categoryId() == null) {
            budget = budgetRepository
                    .findOverallBudget(userId, request.budgetYear(), request.budgetMonth())
                    .orElseGet(() -> Budget.builder()
                            .user(user)
                            .budgetMonth(request.budgetMonth())
                            .budgetYear(request.budgetYear())
                            .build());
        } else {
            Category category = categoryRepository.findByIdAccessibleByUserId(request.categoryId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
            budget = budgetRepository
                    .findByUserIdAndCategoryIdAndBudgetYearAndBudgetMonth(
                            userId, request.categoryId(), request.budgetYear(), request.budgetMonth())
                    .orElseGet(() -> Budget.builder()
                            .user(user)
                            .category(category)
                            .budgetMonth(request.budgetMonth())
                            .budgetYear(request.budgetYear())
                            .build());
        }

        budget.setAmountLimit(request.amountLimit());
        Budget saved = budgetRepository.save(budget);
        log.info("Upserted budget id={} for userId={}", saved.getId(), userId);

        LocalDate start = LocalDate.of(saved.getBudgetYear(), saved.getBudgetMonth(), 1);
        LocalDate end = start.withDayOfMonth(start.lengthOfMonth());
        return toBudgetResponse(saved, userId, start, end);
    }

    @Override
    @Transactional
    public BudgetResponse updateBudget(Long userId, Long budgetId, BudgetRequest request) {
        Budget budget = budgetRepository.findByIdAndUserId(budgetId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Budget not found"));
        budget.setAmountLimit(request.amountLimit());
        Budget saved = budgetRepository.save(budget);

        LocalDate start = LocalDate.of(saved.getBudgetYear(), saved.getBudgetMonth(), 1);
        LocalDate end = start.withDayOfMonth(start.lengthOfMonth());
        return toBudgetResponse(saved, userId, start, end);
    }

    @Override
    @Transactional
    public void deleteBudget(Long userId, Long budgetId) {
        Budget budget = budgetRepository.findByIdAndUserId(budgetId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Budget not found"));
        budgetRepository.delete(budget);
        log.info("Deleted budget id={} for userId={}", budgetId, userId);
    }

    private BudgetResponse toBudgetResponse(Budget budget, Long userId, LocalDate start, LocalDate end) {
        BigDecimal spent = budget.getCategory() == null
                ? expenseRepository.sumAmountByUserIdAndDateRange(userId, start, end)
                : expenseRepository.sumAmountByUserIdAndCategoryAndDateRange(userId, budget.getCategory().getId(), start, end);

        BigDecimal remaining = budget.getAmountLimit().subtract(spent);
        double percentage = budget.getAmountLimit().compareTo(BigDecimal.ZERO) > 0
                ? spent.multiply(BigDecimal.valueOf(100))
                .divide(budget.getAmountLimit(), 2, RoundingMode.HALF_UP)
                .doubleValue()
                : 0.0;

        String alertLevel = percentage >= 100.0
                ? "EXCEEDED_100"
                : (percentage >= 80.0 ? "WARNING_80" : "OK");

        return new BudgetResponse(
                budget.getId(),
                budget.getCategory() != null ? categoryMapper.toResponse(budget.getCategory()) : null,
                budget.getCategory() == null,
                budget.getBudgetMonth(),
                budget.getBudgetYear(),
                budget.getAmountLimit(),
                spent,
                remaining,
                percentage,
                alertLevel
        );
    }
}
