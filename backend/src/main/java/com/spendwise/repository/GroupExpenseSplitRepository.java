package com.spendwise.repository;

import com.spendwise.entity.GroupExpenseSplit;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GroupExpenseSplitRepository extends JpaRepository<GroupExpenseSplit, Long> {
    List<GroupExpenseSplit> findByGroupExpenseId(Long groupExpenseId);
    List<GroupExpenseSplit> findByGroupExpenseGroupId(Long groupId);
}
