package com.spendwise.service;

import com.spendwise.dto.income.IncomeRequest;
import com.spendwise.dto.income.IncomeResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface IncomeService {
    Page<IncomeResponse> getIncomes(Long userId, Pageable pageable);
    IncomeResponse createIncome(Long userId, IncomeRequest request);
    IncomeResponse updateIncome(Long userId, Long incomeId, IncomeRequest request);
    void deleteIncome(Long userId, Long incomeId);
}
