package com.spendwise.repository;

import com.spendwise.entity.SplitGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SplitGroupRepository extends JpaRepository<SplitGroup, Long> {
    List<SplitGroup> findByCreatedByIdOrderByCreatedAtDesc(Long userId);
}
