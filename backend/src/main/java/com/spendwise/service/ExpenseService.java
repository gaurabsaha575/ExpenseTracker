package com.spendwise.service;

import com.spendwise.dto.expense.ExpenseRequest;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.entity.PaymentMethod;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface ExpenseService {

    Page<ExpenseResponse> getExpenses(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            Boolean recurring,
            Pageable pageable
    );

    ExpenseResponse getExpenseById(Long userId, Long expenseId);

    ExpenseResponse createExpense(Long userId, ExpenseRequest request);

    ExpenseResponse updateExpense(Long userId, Long expenseId, ExpenseRequest request);

    void deleteExpense(Long userId, Long expenseId);

    List<ExpenseResponse> getRecurringExpenses(Long userId);

    byte[] exportToCsv(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount
    );

    byte[] exportToPdf(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount
    );
}
