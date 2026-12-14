package com.spendwise.repository;

import com.spendwise.entity.*;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface GroupMessageRepository extends JpaRepository<GroupMessage, Long> {

    List<GroupMessage> findTop100ByGroupIdOrderByIdDesc(Long groupId);

    List<GroupMessage> findByGroupIdAndIdGreaterThanOrderByIdAsc(Long groupId, Long afterId, Pageable pageable);

    Optional<GroupMessage> findFirstByGroupIdOrderByIdDesc(Long groupId);

    Optional<GroupMessage> findBySenderIdAndClientId(Long senderId, String clientId);
}
