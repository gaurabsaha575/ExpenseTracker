package com.spendwise.repository;

import com.spendwise.entity.GroupSettlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GroupSettlementRepository extends JpaRepository<GroupSettlement, Long> {
    List<GroupSettlement> findByGroupIdOrderBySettledAtDesc(Long groupId);
}
