package com.spendwise.controller;

import com.spendwise.dto.income.IncomeRequest;
import com.spendwise.dto.income.IncomeResponse;
import com.spendwise.service.IncomeService;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/incomes")
@RequiredArgsConstructor
@Tag(name = "Income & Allowance", description = "Monthly allowance and income tracking")
public class IncomeController {

    private final IncomeService incomeService;

    @GetMapping
    @Operation(summary = "List income records with pagination")
    public ResponseEntity<Page<IncomeResponse>> getIncomes(
            @PageableDefault(size = 15, sort = "incomeDate", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(incomeService.getIncomes(SecurityUtils.getCurrentUserId(), pageable));
    }

    @PostMapping
    @Operation(summary = "Create an income or allowance entry")
    public ResponseEntity<IncomeResponse> createIncome(@Valid @RequestBody IncomeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(incomeService.createIncome(SecurityUtils.getCurrentUserId(), request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update an income entry")
    public ResponseEntity<IncomeResponse> updateIncome(
            @PathVariable Long id,
            @Valid @RequestBody IncomeRequest request
    ) {
        return ResponseEntity.ok(incomeService.updateIncome(SecurityUtils.getCurrentUserId(), id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete an income entry")
    public ResponseEntity<Void> deleteIncome(@PathVariable Long id) {
        incomeService.deleteIncome(SecurityUtils.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
