package com.spendwise.service;

import com.spendwise.entity.SavingsGoal;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.repository.SavingsGoalRepository;
import com.spendwise.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SavingsGoalService {

    private final SavingsGoalRepository goalRepository;
    private final UserRepository userRepository;

    public record CreateGoalRequest(String name, BigDecimal targetAmount, BigDecimal currentAmount, LocalDate targetDate, String color) {}
    public record ContributeRequest(BigDecimal amount) {}
    public record GoalResponse(
            Long id,
            String name,
            BigDecimal targetAmount,
            BigDecimal currentAmount,
            LocalDate targetDate,
            String color,
            double progressPercent,
            long monthsRemaining,
            BigDecimal requiredMonthlyContribution
    ) {}

    @Transactional(readOnly = true)
    public List<GoalResponse> listGoals(Long userId) {
        return goalRepository.findByUserIdOrderByTargetDateAsc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public GoalResponse createGoal(Long userId, CreateGoalRequest req) {
        if (req.name() == null || req.name().isBlank()) throw new BadRequestException("Goal name is required");
        if (req.targetAmount() == null || req.targetAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Target amount must be positive");
        }
        User user = userRepository.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        SavingsGoal goal = goalRepository.save(SavingsGoal.builder()
                .user(user)
                .name(req.name().trim())
                .targetAmount(req.targetAmount())
                .currentAmount(req.currentAmount() != null ? req.currentAmount() : BigDecimal.ZERO)
                .targetDate(req.targetDate() != null ? req.targetDate() : LocalDate.now().plusMonths(6))
                .color(req.color() != null && !req.color().isBlank() ? req.color() : "#6366F1")
                .build());
        return toResponse(goal);
    }

    @Transactional
    public GoalResponse contribute(Long userId, Long goalId, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Contribution must be positive");
        }
        SavingsGoal goal = goalRepository.findByIdAndUserId(goalId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Goal not found"));
        goal.setCurrentAmount(goal.getCurrentAmount().add(amount));
        return toResponse(goalRepository.save(goal));
    }

    @Transactional
    public void deleteGoal(Long userId, Long goalId) {
        SavingsGoal goal = goalRepository.findByIdAndUserId(goalId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Goal not found"));
        goalRepository.delete(goal);
    }

    private GoalResponse toResponse(SavingsGoal g) {
        BigDecimal remaining = g.getTargetAmount().subtract(g.getCurrentAmount()).max(BigDecimal.ZERO);
        double pct = g.getTargetAmount().compareTo(BigDecimal.ZERO) > 0
                ? Math.min(100.0, g.getCurrentAmount().multiply(BigDecimal.valueOf(100))
                .divide(g.getTargetAmount(), 1, RoundingMode.HALF_UP).doubleValue())
                : 0.0;
        long months = Math.max(1, ChronoUnit.MONTHS.between(LocalDate.now(), g.getTargetDate()) + 1);
        BigDecimal monthly = remaining.divide(BigDecimal.valueOf(months), 2, RoundingMode.CEILING);
        return new GoalResponse(g.getId(), g.getName(), g.getTargetAmount(), g.getCurrentAmount(), g.getTargetDate(), g.getColor(), pct, months, monthly);
    }
}
