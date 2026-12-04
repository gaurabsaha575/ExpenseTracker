package com.spendwise.repository;

import com.spendwise.entity.Budget;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface BudgetRepository extends JpaRepository<Budget, Long> {

    Optional<Budget> findByIdAndUserId(Long id, Long userId);

    List<Budget> findByUserIdAndBudgetYearAndBudgetMonth(Long userId, Integer year, Integer month);

    @Query("SELECT b FROM Budget b WHERE b.user.id = :userId AND b.category IS NULL AND b.budgetYear = :year AND b.budgetMonth = :month")
    Optional<Budget> findOverallBudget(Long userId, Integer year, Integer month);

    Optional<Budget> findByUserIdAndCategoryIdAndBudgetYearAndBudgetMonth(Long userId, Long categoryId, Integer year, Integer month);
}
