package com.spendwise.service;

import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.dto.expense.ExpenseRequest;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.entity.Expense;
import com.spendwise.entity.PaymentMethod;
import com.spendwise.repository.ExpenseRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class StatementImportService {

    private static final Pattern SMS_AMOUNT = Pattern.compile("(?:rs\\.?|inr|₹)\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE);
    private static final Pattern SMS_MERCHANT = Pattern.compile("(?:to|at|towards|for)\\s+([A-Za-z0-9 &._-]{2,40}?)(?:\\s+(?:via|on|using|ref|upi)|[.,;]|$)", Pattern.CASE_INSENSITIVE);

    private final CategoryService categoryService;
    private final ExpenseRepository expenseRepository;
    private final ExpenseService expenseService;

    public record ParseStatementRequest(String rawText, String mode) {}
    public record ParsedRowDto(
            String tempId,
            String title,
            BigDecimal amount,
            LocalDate expenseDate,
            Long categoryId,
            String categoryName,
            PaymentMethod paymentMethod,
            boolean duplicate
    ) {}
    public record ConfirmImportRequest(List<ExpenseRequest> items) {}

    @Transactional(readOnly = true)
    public List<ParsedRowDto> parseStatement(Long userId, ParseStatementRequest req) {
        String raw = req.rawText() == null ? "" : req.rawText().trim();
        if (raw.isBlank()) return List.of();

        List<CategoryResponse> categories = categoryService.getAllCategories(userId);
        List<Expense> existing = expenseRepository.findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(
                userId, LocalDate.now().minusDays(90), LocalDate.now().plusDays(1));

        List<ParsedRowDto> rows = new ArrayList<>();
        String[] lines = raw.split("\\r?\\n");
        boolean isCsv = "CSV".equalsIgnoreCase(req.mode()) || (lines.length > 0 && lines[0].contains(","));

        for (int idx = 0; idx < lines.length; idx++) {
            String line = lines[idx].trim();
            if (line.isBlank()) continue;
            if (isCsv && idx == 0 && line.toLowerCase(Locale.ROOT).contains("amount")) continue;

            ParsedRowDto parsed = isCsv
                    ? parseCsvLine(line, idx, categories, existing)
                    : parseSmsLine(line, idx, categories, existing);
            if (parsed != null && parsed.amount() != null && parsed.amount().compareTo(BigDecimal.ZERO) > 0) {
                rows.add(parsed);
            }
        }
        return rows;
    }

    @Transactional
    public List<ExpenseResponse> confirmImport(Long userId, ConfirmImportRequest req) {
        if (req.items() == null || req.items().isEmpty()) return List.of();
        List<ExpenseResponse> saved = new ArrayList<>();
        for (ExpenseRequest item : req.items()) {
            saved.add(expenseService.createExpense(userId, item));
        }
        return saved;
    }

    private ParsedRowDto parseCsvLine(String line, int idx, List<CategoryResponse> categories, List<Expense> existing) {
        String[] parts = line.split(",");
        if (parts.length < 2) return null;

        LocalDate date = LocalDate.now();
        String title = "Imported Expense";
        BigDecimal amount = null;

        if (parts.length >= 3) {
            date = tryParseDate(parts[0].trim());
            title = parts[1].trim();
            amount = tryParseAmount(parts[2].trim());
        } else {
            title = parts[0].trim();
            amount = tryParseAmount(parts[1].trim());
        }
        if (amount == null) return null;

        CategoryResponse cat = autoCategorize(title, categories);
        PaymentMethod pm = detectMethod(line);
        boolean dup = isDuplicate(existing, date, amount, title);
        return new ParsedRowDto("row-" + idx, title, amount, date, cat.id(), cat.name(), pm, dup);
    }

    private ParsedRowDto parseSmsLine(String line, int idx, List<CategoryResponse> categories, List<Expense> existing) {
        Matcher mAmt = SMS_AMOUNT.matcher(line);
        if (!mAmt.find()) return null;
        BigDecimal amount = tryParseAmount(mAmt.group(1));
        if (amount == null) return null;

        String title = "UPI Payment";
        Matcher mMerch = SMS_MERCHANT.matcher(line);
        if (mMerch.find()) {
            title = mMerch.group(1).trim();
        }
        LocalDate date = LocalDate.now();
        CategoryResponse cat = autoCategorize(line + " " + title, categories);
        PaymentMethod pm = detectMethod(line);
        boolean dup = isDuplicate(existing, date, amount, title);
        return new ParsedRowDto("sms-" + idx, title, amount, date, cat.id(), cat.name(), pm, dup);
    }

    private CategoryResponse autoCategorize(String text, List<CategoryResponse> categories) {
        String lower = text.toLowerCase(Locale.ROOT);
        Map<String, List<String>> rules = Map.of(
                "Food", List.of("swiggy", "zomato", "blinkit", "zepto", "food", "lunch", "dinner", "cafe", "coffee", "restaurant", "canteen"),
                "Travel", List.of("uber", "ola", "rapido", "metro", "irctc", "bus", "auto", "petrol", "fuel", "flight"),
                "Books", List.of("amazon", "flipkart", "book", "udemy", "coursera", "stationery", "xerox"),
                "Rent", List.of("rent", "hostel", "electricity", "jio", "airtel", "wifi", "broadband"),
                "Entertainment", List.of("netflix", "spotify", "pvr", "inox", "bookmyshow", "movie", "hotstar"),
                "Fees", List.of("college", "tuition", "exam", "fee"),
                "Health", List.of("pharmacy", "apollo", "medplus", "doctor", "hospital", "gym")
        );
        for (var entry : rules.entrySet()) {
            if (entry.getValue().stream().anyMatch(lower::contains)) {
                Optional<CategoryResponse> found = categories.stream()
                        .filter(c -> c.name().equalsIgnoreCase(entry.getKey()))
                        .findFirst();
                if (found.isPresent()) return found.get();
            }
        }
        return categories.stream()
                .filter(c -> c.name().equalsIgnoreCase("Others"))
                .findFirst()
                .orElse(categories.get(0));
    }

    private PaymentMethod detectMethod(String text) {
        String l = text.toLowerCase(Locale.ROOT);
        if (l.contains("card") || l.contains("credit") || l.contains("debit")) return PaymentMethod.CARD;
        if (l.contains("cash")) return PaymentMethod.CASH;
        if (l.contains("neft") || l.contains("imps") || l.contains("bank")) return PaymentMethod.BANK_TRANSFER;
        return PaymentMethod.UPI;
    }

    private boolean isDuplicate(List<Expense> existing, LocalDate date, BigDecimal amount, String title) {
        return existing.stream().anyMatch(e ->
                e.getExpenseDate().equals(date)
                        && e.getAmount().compareTo(amount) == 0
                        && e.getTitle().equalsIgnoreCase(title));
    }

    private BigDecimal tryParseAmount(String raw) {
        try {
            String cleaned = raw.replaceAll("[^0-9.-]", "");
            if (cleaned.isBlank()) return null;
            return new BigDecimal(cleaned).abs();
        } catch (Exception e) {
            return null;
        }
    }

    private LocalDate tryParseDate(String raw) {
        List<DateTimeFormatter> fmts = List.of(
                DateTimeFormatter.ISO_LOCAL_DATE,
                DateTimeFormatter.ofPattern("dd-MM-yyyy"),
                DateTimeFormatter.ofPattern("dd/MM/yyyy")
        );
        for (DateTimeFormatter f : fmts) {
            try {
                return LocalDate.parse(raw, f);
            } catch (Exception ignored) {
            }
        }
        return LocalDate.now();
    }
}
