package com.spendwise.controller;

import com.spendwise.service.SavingsService;
import com.spendwise.service.SavingsService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/savings")
@RequiredArgsConstructor
@Tag(name = "Savings", description = "Savings accounts (bank, cash, wallet...) with deposits and spends")
public class SavingsController {

    private final SavingsService savingsService;

    @GetMapping
    @Operation(summary = "Total savings, spend this month and all accounts")
    public ResponseEntity<SummaryDto> summary() {
        return ResponseEntity.ok(savingsService.summary(SecurityUtils.getCurrentUserId()));
    }

    @PostMapping("/accounts")
    @Operation(summary = "Create a savings account with an optional opening balance")
    public ResponseEntity<AccountDto> createAccount(@RequestBody AccountRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(savingsService.createAccount(SecurityUtils.getCurrentUserId(), req));
    }

    @PutMapping("/accounts/{id}")
    @Operation(summary = "Rename or retype a savings account")
    public ResponseEntity<AccountDto> updateAccount(@PathVariable Long id, @RequestBody AccountRequest req) {
        return ResponseEntity.ok(savingsService.updateAccount(SecurityUtils.getCurrentUserId(), id, req));
    }

    @DeleteMapping("/accounts/{id}")
    @Operation(summary = "Delete a savings account and its history")
    public ResponseEntity<Void> deleteAccount(@PathVariable Long id) {
        savingsService.deleteAccount(SecurityUtils.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/transactions")
    @Operation(summary = "Deposits and spends, newest first")
    public ResponseEntity<List<TransactionDto>> transactions(@RequestParam(required = false) Long accountId,
                                                             @RequestParam(defaultValue = "50") int limit) {
        return ResponseEntity.ok(savingsService.transactions(SecurityUtils.getCurrentUserId(), accountId, limit));
    }

    @PostMapping("/transactions")
    @Operation(summary = "Add money to, or spend from, a savings account")
    public ResponseEntity<TransactionDto> addTransaction(@RequestBody TransactionRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(savingsService.addTransaction(SecurityUtils.getCurrentUserId(), req));
    }

    @PutMapping("/transactions/{id}")
    @Operation(summary = "Edit a transaction; balances are corrected automatically")
    public ResponseEntity<TransactionDto> updateTransaction(@PathVariable Long id, @RequestBody TransactionRequest req) {
        return ResponseEntity.ok(savingsService.updateTransaction(SecurityUtils.getCurrentUserId(), id, req));
    }

    @DeleteMapping("/transactions/{id}")
    @Operation(summary = "Delete a transaction and reverse its effect on the balance")
    public ResponseEntity<Void> deleteTransaction(@PathVariable Long id) {
        savingsService.deleteTransaction(SecurityUtils.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
