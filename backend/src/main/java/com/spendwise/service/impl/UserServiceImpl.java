package com.spendwise.service.impl;

import com.spendwise.dto.user.ChangePasswordRequest;
import com.spendwise.dto.user.OnboardingRequest;
import com.spendwise.dto.user.UpdateProfileRequest;
import com.spendwise.dto.user.UserResponse;
import com.spendwise.entity.Budget;
import com.spendwise.entity.Income;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.UserMapper;
import com.spendwise.repository.BudgetRepository;
import com.spendwise.repository.IncomeRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final BudgetRepository budgetRepository;
    private final IncomeRepository incomeRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserMapper userMapper;

    @Override
    @Transactional
    public UserResponse getCurrentUser(Long userId) {
        User user = findUser(userId);
        if (user.getUserCode() == null || user.getUserCode().isBlank()) {
            // Accounts created before unique IDs existed get theirs the first time they open the app.
            user.setUserCode(com.spendwise.util.UserCodes.generate(userRepository));
            user = userRepository.save(user);
        }
        return userMapper.toResponse(user);
    }

    @Override
    @Transactional
    public UserResponse updateProfile(Long userId, UpdateProfileRequest request) {
        User user = findUser(userId);
        user.setFullName(request.fullName().trim());
        user.setCurrency(request.currency().trim().toUpperCase());
        user.setThemePreference(request.themePreference().trim().toLowerCase());
        if (request.monthlyAllowance() != null) {
            user.setMonthlyAllowance(request.monthlyAllowance());
        }
        if (request.overallMonthlyBudget() != null) {
            user.setOverallMonthlyBudget(request.overallMonthlyBudget());
        }
        User saved = userRepository.save(user);
        log.info("Updated profile for userId={}", userId);
        return userMapper.toResponse(saved);
    }

    @Override
    @Transactional
    public UserResponse completeOnboarding(Long userId, OnboardingRequest request) {
        User user = findUser(userId);
        user.setMonthlyAllowance(request.monthlyAllowance());
        user.setOverallMonthlyBudget(request.overallMonthlyBudget());
        user.setCurrency(request.currency().trim().toUpperCase());
        user.setOnboardingCompleted(true);
        User saved = userRepository.save(user);

        LocalDate today = LocalDate.now();
        if (request.overallMonthlyBudget().compareTo(BigDecimal.ZERO) > 0) {
            Budget overall = budgetRepository
                    .findOverallBudget(userId, today.getYear(), today.getMonthValue())
                    .orElseGet(() -> Budget.builder()
                            .user(saved)
                            .budgetMonth(today.getMonthValue())
                            .budgetYear(today.getYear())
                            .build());
            overall.setAmountLimit(request.overallMonthlyBudget());
            budgetRepository.save(overall);
        }

        if (request.monthlyAllowance().compareTo(BigDecimal.ZERO) > 0) {
            LocalDate start = today.withDayOfMonth(1);
            LocalDate end = today.withDayOfMonth(today.lengthOfMonth());
            if (incomeRepository.findByUserIdAndIncomeDateBetweenOrderByIncomeDateDesc(userId, start, end).isEmpty()) {
                incomeRepository.save(Income.builder()
                        .user(saved)
                        .source("Monthly Allowance")
                        .amount(request.monthlyAllowance())
                        .incomeDate(start)
                        .recurring(true)
                        .notes("Initial monthly allowance from onboarding")
                        .build());
            }
        }

        log.info("Completed onboarding for userId={}", userId);
        return userMapper.toResponse(saved);
    }

    @Override
    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest request) {
        User user = findUser(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        log.info("Password changed for userId={}", userId);
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
