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

public interface SavingsAccountRepository extends JpaRepository<SavingsAccount, Long> {

    List<SavingsAccount> findByUserIdOrderByCreatedAtAsc(Long userId);

    Optional<SavingsAccount> findByIdAndUserId(Long id, Long userId);
}
