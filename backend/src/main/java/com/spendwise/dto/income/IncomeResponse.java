package com.spendwise.dto.income;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record IncomeResponse(
        Long id,
        String source,
        BigDecimal amount,
        LocalDate incomeDate,
        boolean recurring,
        String notes,
        LocalDateTime createdAt
) {}
