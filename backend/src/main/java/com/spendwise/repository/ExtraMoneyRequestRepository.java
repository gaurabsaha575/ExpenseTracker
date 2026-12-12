package com.spendwise.repository;

import com.spendwise.entity.ExtraMoneyRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ExtraMoneyRequestRepository extends JpaRepository<ExtraMoneyRequest, Long> {
    List<ExtraMoneyRequest> findByStudentUserIdOrderByCreatedAtDesc(Long studentUserId);
    List<ExtraMoneyRequest> findByParentUserIdOrderByCreatedAtDesc(Long parentUserId);
}
