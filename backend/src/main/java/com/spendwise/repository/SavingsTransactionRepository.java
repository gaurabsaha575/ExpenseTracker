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

public interface SavingsTransactionRepository extends JpaRepository<SavingsTransaction, Long> {

    List<SavingsTransaction> findByUserIdOrderByTxnDateDescIdDesc(Long userId, Pageable pageable);

    List<SavingsTransaction> findByAccountIdOrderByTxnDateDescIdDesc(Long accountId, Pageable pageable);

    Optional<SavingsTransaction> findByIdAndUserId(Long id, Long userId);

    List<SavingsTransaction> findByAccountId(Long accountId);

    @Query("select coalesce(sum(t.amount), 0) from SavingsTransaction t where t.user.id = :userId and t.txnType = 'WITHDRAWAL' and t.txnDate between :from and :to")
    BigDecimal sumWithdrawals(@Param("userId") Long userId, @Param("from") LocalDate from, @Param("to") LocalDate to);
}
