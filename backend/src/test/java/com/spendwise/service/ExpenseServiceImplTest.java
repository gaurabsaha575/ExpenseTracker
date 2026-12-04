package com.spendwise.service;

import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.dto.expense.ExpenseRequest;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.entity.*;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.ExpenseMapper;
import com.spendwise.repository.CategoryRepository;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.impl.ExpenseServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExpenseServiceImplTest {

    @Mock private ExpenseRepository expenseRepository;
    @Mock private CategoryRepository categoryRepository;
    @Mock private UserRepository userRepository;
    @Mock private ExpenseMapper expenseMapper;

    @InjectMocks
    private ExpenseServiceImpl expenseService;

    private User user;
    private Category category;
    private Expense expense;
    private ExpenseResponse expenseResponse;

    @BeforeEach
    void setUp() {
        user = User.builder().id(1L).email("demo@spendwise.com").fullName("Demo").passwordHash("h").build();
        category = Category.builder().id(1L).name("Food").color("#F97316").icon("utensils").defaultCategory(true).build();
        expense = Expense.builder()
                .id(10L)
                .user(user)
                .category(category)
                .title("Lunch")
                .amount(BigDecimal.valueOf(250))
                .expenseDate(LocalDate.of(2026, 12, 3))
                .paymentMethod(PaymentMethod.UPI)
                .build();
        expenseResponse = new ExpenseResponse(
                10L, "Lunch", BigDecimal.valueOf(250), LocalDate.of(2026, 12, 3),
                PaymentMethod.UPI, null, null, false, null, null,
                new CategoryResponse(1L, "Food", "#F97316", "utensils", true), LocalDateTime.now()
        );
    }

    @Test
    void createExpense_Success() {
        ExpenseRequest req = new ExpenseRequest(
                1L, "Lunch", BigDecimal.valueOf(250), LocalDate.of(2026, 12, 3),
                PaymentMethod.UPI, "Cafeteria", "REC-1", false, null, null
        );
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(categoryRepository.findByIdAccessibleByUserId(1L, 1L)).thenReturn(Optional.of(category));
        when(expenseRepository.save(any(Expense.class))).thenReturn(expense);
        when(expenseMapper.toResponse(expense)).thenReturn(expenseResponse);

        ExpenseResponse result = expenseService.createExpense(1L, req);

        assertThat(result.title()).isEqualTo("Lunch");
        assertThat(result.amount()).isEqualByComparingTo("250");
    }

    @Test
    void createExpense_RecurringWithoutFrequency_ThrowsBadRequest() {
        ExpenseRequest req = new ExpenseRequest(
                1L, "Spotify", BigDecimal.valueOf(199), LocalDate.of(2026, 12, 3),
                PaymentMethod.CARD, null, null, true, null, null
        );
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(categoryRepository.findByIdAccessibleByUserId(1L, 1L)).thenReturn(Optional.of(category));

        assertThatThrownBy(() -> expenseService.createExpense(1L, req))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void deleteExpense_NotFound_ThrowsNotFound() {
        when(expenseRepository.findByIdAndUserId(99L, 1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> expenseService.deleteExpense(1L, 99L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void deleteExpense_Success() {
        when(expenseRepository.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(expense));

        expenseService.deleteExpense(1L, 10L);

        verify(expenseRepository).delete(expense);
    }
}
