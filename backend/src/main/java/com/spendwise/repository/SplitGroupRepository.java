package com.spendwise.repository;

import com.spendwise.entity.SplitGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface SplitGroupRepository extends JpaRepository<SplitGroup, Long> {
    List<SplitGroup> findByCreatedByIdOrderByCreatedAtDesc(Long userId);

    @Query("select g from SplitGroup g where g.createdBy.id = :userId "
            + "or exists (select 1 from SplitGroupMember m where m.group = g and m.user.id = :userId) "
            + "order by g.createdAt desc")
    List<SplitGroup> findAccessibleByUser(@Param("userId") Long userId);
}
