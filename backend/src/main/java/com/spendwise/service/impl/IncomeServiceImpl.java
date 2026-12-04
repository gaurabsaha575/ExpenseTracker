package com.spendwise.service.impl;

import com.spendwise.dto.income.IncomeRequest;
import com.spendwise.dto.income.IncomeResponse;
import com.spendwise.entity.Income;
import com.spendwise.entity.User;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.IncomeMapper;
import com.spendwise.repository.IncomeRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.IncomeService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class IncomeServiceImpl implements IncomeService {

    private final IncomeRepository incomeRepository;
    private final UserRepository userRepository;
    private final IncomeMapper incomeMapper;

    @Override
    @Transactional(readOnly = true)
    public Page<IncomeResponse> getIncomes(Long userId, Pageable pageable) {
        return incomeRepository.findByUserId(userId, pageable)
                .map(incomeMapper::toResponse);
    }

    @Override
    @Transactional
    public IncomeResponse createIncome(Long userId, IncomeRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Income income = Income.builder()
                .user(user)
                .source(request.source().trim())
                .amount(request.amount())
                .incomeDate(request.incomeDate())
                .recurring(request.recurring())
                .notes(request.notes() != null ? request.notes().trim() : null)
                .build();

        Income saved = incomeRepository.save(income);
        log.info("Created income id={} for userId={}", saved.getId(), userId);
        return incomeMapper.toResponse(saved);
    }

    @Override
    @Transactional
    public IncomeResponse updateIncome(Long userId, Long incomeId, IncomeRequest request) {
        Income income = incomeRepository.findByIdAndUserId(incomeId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Income record not found"));

        income.setSource(request.source().trim());
        income.setAmount(request.amount());
        income.setIncomeDate(request.incomeDate());
        income.setRecurring(request.recurring());
        income.setNotes(request.notes() != null ? request.notes().trim() : null);

        return incomeMapper.toResponse(incomeRepository.save(income));
    }

    @Override
    @Transactional
    public void deleteIncome(Long userId, Long incomeId) {
        Income income = incomeRepository.findByIdAndUserId(incomeId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Income record not found"));
        incomeRepository.delete(income);
        log.info("Deleted income id={} for userId={}", incomeId, userId);
    }
}
