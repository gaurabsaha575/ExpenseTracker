package com.spendwise.controller;

import com.spendwise.dto.expense.ExpenseRequest;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.dto.expense.SmartExpenseParseRequest;
import com.spendwise.dto.expense.SmartExpenseParseResponse;
import com.spendwise.entity.PaymentMethod;
import com.spendwise.service.ExpenseService;
import com.spendwise.service.SmartExpenseParserService;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/expenses")
@RequiredArgsConstructor
@Tag(name = "Expenses", description = "Expense CRUD, filtering, recurring items, and CSV/PDF export")
public class ExpenseController {

    private final ExpenseService expenseService;
    private final SmartExpenseParserService smartExpenseParserService;

    @GetMapping
    @Operation(summary = "List expenses with search, filters, sorting, and pagination")
    public ResponseEntity<Page<ExpenseResponse>> getExpenses(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) BigDecimal minAmount,
            @RequestParam(required = false) BigDecimal maxAmount,
            @RequestParam(required = false) Boolean recurring,
            @PageableDefault(size = 15, sort = "expenseDate", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(expenseService.getExpenses(
                SecurityUtils.getCurrentUserId(),
                search, categoryId, paymentMethod, startDate, endDate, minAmount, maxAmount, recurring, pageable
        ));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a single expense by ID")
    public ResponseEntity<ExpenseResponse> getExpenseById(@PathVariable Long id) {
        return ResponseEntity.ok(expenseService.getExpenseById(SecurityUtils.getCurrentUserId(), id));
    }

    @PostMapping("/parse")
    @Operation(summary = "Parse natural language expense text into structured fields")
    public ResponseEntity<SmartExpenseParseResponse> parseExpense(@Valid @RequestBody SmartExpenseParseRequest request) {
        return ResponseEntity.ok(smartExpenseParserService.parse(SecurityUtils.getCurrentUserId(), request.text()));
    }

    @PostMapping
    @Operation(summary = "Create a new expense")
    public ResponseEntity<ExpenseResponse> createExpense(@Valid @RequestBody ExpenseRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(expenseService.createExpense(SecurityUtils.getCurrentUserId(), request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update an existing expense")
    public ResponseEntity<ExpenseResponse> updateExpense(
            @PathVariable Long id,
            @Valid @RequestBody ExpenseRequest request
    ) {
        return ResponseEntity.ok(expenseService.updateExpense(SecurityUtils.getCurrentUserId(), id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete an expense")
    public ResponseEntity<Void> deleteExpense(@PathVariable Long id) {
        expenseService.deleteExpense(SecurityUtils.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/recurring")
    @Operation(summary = "List recurring expenses")
    public ResponseEntity<List<ExpenseResponse>> getRecurringExpenses() {
        return ResponseEntity.ok(expenseService.getRecurringExpenses(SecurityUtils.getCurrentUserId()));
    }

    @GetMapping("/export/csv")
    @Operation(summary = "Export filtered expenses to CSV")
    public ResponseEntity<byte[]> exportCsv(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) BigDecimal minAmount,
            @RequestParam(required = false) BigDecimal maxAmount
    ) {
        byte[] csv = expenseService.exportToCsv(
                SecurityUtils.getCurrentUserId(), search, categoryId, paymentMethod, startDate, endDate, minAmount, maxAmount
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=spendwise-expenses.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv);
    }

    @GetMapping("/export/pdf")
    @Operation(summary = "Export filtered expenses to PDF")
    public ResponseEntity<byte[]> exportPdf(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) BigDecimal minAmount,
            @RequestParam(required = false) BigDecimal maxAmount
    ) {
        byte[] pdf = expenseService.exportToPdf(
                SecurityUtils.getCurrentUserId(), search, categoryId, paymentMethod, startDate, endDate, minAmount, maxAmount
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=spendwise-expenses.pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
