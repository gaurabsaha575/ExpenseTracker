package com.spendwise.service;

import com.spendwise.dto.budget.BudgetResponse;
import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.entity.Budget;
import com.spendwise.entity.Category;
import com.spendwise.entity.User;
import com.spendwise.mapper.CategoryMapper;
import com.spendwise.repository.BudgetRepository;
import com.spendwise.repository.CategoryRepository;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.impl.BudgetServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BudgetServiceImplTest {

    @Mock private BudgetRepository budgetRepository;
    @Mock private CategoryRepository categoryRepository;
    @Mock private ExpenseRepository expenseRepository;
    @Mock private UserRepository userRepository;
    @Mock private CategoryMapper categoryMapper;

    @InjectMocks
    private BudgetServiceImpl budgetService;

    @Test
    void getBudgetsForMonth_ComputesAlertLevels() {
        User user = User.builder().id(1L).build();
        Category food = Category.builder().id(1L).name("Food").color("#F97316").icon("utensils").build();

        Budget overall = Budget.builder().id(1L).user(user).budgetMonth(12).budgetYear(2026)
                .amountLimit(BigDecimal.valueOf(10000)).build();
        Budget foodBudget = Budget.builder().id(2L).user(user).category(food).budgetMonth(12).budgetYear(2026)
                .amountLimit(BigDecimal.valueOf(1000)).build();

        when(budgetRepository.findByUserIdAndBudgetYearAndBudgetMonth(1L, 2026, 12))
                .thenReturn(List.of(overall, foodBudget));
        when(expenseRepository.sumAmountByUserIdAndDateRange(eq(1L), any(), any()))
                .thenReturn(BigDecimal.valueOf(8500));
        when(expenseRepository.sumAmountByUserIdAndCategoryAndDateRange(eq(1L), eq(1L), any(), any()))
                .thenReturn(BigDecimal.valueOf(1200));
        when(categoryMapper.toResponse(food))
                .thenReturn(new CategoryResponse(1L, "Food", "#F97316", "utensils", true));

        List<BudgetResponse> results = budgetService.getBudgetsForMonth(1L, 12, 2026);

        assertThat(results).hasSize(2);
        assertThat(results.get(0).alertLevel()).isEqualTo("WARNING_80");
        assertThat(results.get(1).alertLevel()).isEqualTo("EXCEEDED_100");
    }
}
