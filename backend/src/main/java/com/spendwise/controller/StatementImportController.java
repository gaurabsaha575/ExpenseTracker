package com.spendwise.controller;

import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.service.StatementImportService;
import com.spendwise.service.StatementImportService.*;
import com.spendwise.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/imports")
@RequiredArgsConstructor
@Tag(name = "Statement Import", description = "Parse CSV bank statements and UPI SMS with auto-categorization and duplicate detection")
public class StatementImportController {

    private final StatementImportService statementImportService;

    @PostMapping("/parse")
    @Operation(summary = "Parse CSV or UPI SMS text for review before importing")
    public ResponseEntity<List<ParsedRowDto>> parse(@RequestBody ParseStatementRequest request) {
        return ResponseEntity.ok(statementImportService.parseStatement(SecurityUtils.getCurrentUserId(), request));
    }

    @PostMapping("/confirm")
    @Operation(summary = "Bulk import reviewed expense rows")
    public ResponseEntity<List<ExpenseResponse>> confirm(@RequestBody ConfirmImportRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(statementImportService.confirmImport(SecurityUtils.getCurrentUserId(), request));
    }
}
