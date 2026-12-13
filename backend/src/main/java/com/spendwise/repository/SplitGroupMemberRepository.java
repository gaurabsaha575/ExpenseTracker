package com.spendwise.repository;

import com.spendwise.entity.SplitGroupMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SplitGroupMemberRepository extends JpaRepository<SplitGroupMember, Long> {
    List<SplitGroupMember> findByGroupIdOrderByIdAsc(Long groupId);
    boolean existsByGroupIdAndUserId(Long groupId, Long userId);
}
