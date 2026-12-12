package com.spendwise.repository;

import com.spendwise.entity.GroupExpense;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GroupExpenseRepository extends JpaRepository<GroupExpense, Long> {
    List<GroupExpense> findByGroupIdOrderByExpenseDateDescIdDesc(Long groupId);
}
