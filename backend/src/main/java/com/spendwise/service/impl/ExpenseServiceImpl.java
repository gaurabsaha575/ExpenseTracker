package com.spendwise.service.impl;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.spendwise.dto.expense.ExpenseRequest;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.entity.Category;
import com.spendwise.entity.Expense;
import com.spendwise.entity.PaymentMethod;
import com.spendwise.entity.RecurringFrequency;
import com.spendwise.entity.User;
import com.spendwise.exception.BadRequestException;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.ExpenseMapper;
import com.spendwise.repository.CategoryRepository;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.ExpenseService;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.OutputStreamWriter;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class ExpenseServiceImpl implements ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final ExpenseMapper expenseMapper;

    @Override
    @Transactional(readOnly = true)
    public Page<ExpenseResponse> getExpenses(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            Boolean recurring,
            Pageable pageable
    ) {
        Specification<Expense> spec = buildSpec(userId, search, categoryId, paymentMethod, startDate, endDate, minAmount, maxAmount, recurring);
        return expenseRepository.findAll(spec, pageable).map(expenseMapper::toResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public ExpenseResponse getExpenseById(Long userId, Long expenseId) {
        Expense expense = expenseRepository.findByIdAndUserId(expenseId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
        return expenseMapper.toResponse(expense);
    }

    @Override
    @Transactional
    public ExpenseResponse createExpense(Long userId, ExpenseRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Category category = categoryRepository.findByIdAccessibleByUserId(request.categoryId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        validateRecurringFields(request);

        Expense expense = Expense.builder()
                .user(user)
                .category(category)
                .title(request.title().trim())
                .amount(request.amount())
                .expenseDate(request.expenseDate())
                .paymentMethod(request.paymentMethod())
                .notes(request.notes() != null ? request.notes().trim() : null)
                .receiptTag(request.receiptTag() != null ? request.receiptTag().trim() : null)
                .recurring(request.recurring())
                .recurringFrequency(request.recurring() ? request.recurringFrequency() : null)
                .nextDueDate(resolveNextDueDate(request))
                .build();

        Expense saved = expenseRepository.save(expense);
        log.info("Created expense id={} for userId={}", saved.getId(), userId);
        return expenseMapper.toResponse(saved);
    }

    @Override
    @Transactional
    public ExpenseResponse updateExpense(Long userId, Long expenseId, ExpenseRequest request) {
        Expense expense = expenseRepository.findByIdAndUserId(expenseId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
        Category category = categoryRepository.findByIdAccessibleByUserId(request.categoryId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        validateRecurringFields(request);

        expense.setCategory(category);
        expense.setTitle(request.title().trim());
        expense.setAmount(request.amount());
        expense.setExpenseDate(request.expenseDate());
        expense.setPaymentMethod(request.paymentMethod());
        expense.setNotes(request.notes() != null ? request.notes().trim() : null);
        expense.setReceiptTag(request.receiptTag() != null ? request.receiptTag().trim() : null);
        expense.setRecurring(request.recurring());
        expense.setRecurringFrequency(request.recurring() ? request.recurringFrequency() : null);
        expense.setNextDueDate(resolveNextDueDate(request));

        return expenseMapper.toResponse(expenseRepository.save(expense));
    }

    @Override
    @Transactional
    public void deleteExpense(Long userId, Long expenseId) {
        Expense expense = expenseRepository.findByIdAndUserId(expenseId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
        expenseRepository.delete(expense);
        log.info("Deleted expense id={} for userId={}", expenseId, userId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ExpenseResponse> getRecurringExpenses(Long userId) {
        return expenseRepository.findByUserIdAndRecurringTrueOrderByNextDueDateAsc(userId)
                .stream()
                .map(expenseMapper::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportToCsv(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount
    ) {
        List<Expense> expenses = expenseRepository.findAll(
                buildSpec(userId, search, categoryId, paymentMethod, startDate, endDate, minAmount, maxAmount, null),
                Sort.by(Sort.Direction.DESC, "expenseDate")
        );

        try (ByteArrayOutputStream out = new ByteArrayOutputStream();
             OutputStreamWriter writer = new OutputStreamWriter(out, StandardCharsets.UTF_8);
             CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT.builder()
                     .setHeader("Date", "Title", "Category", "Payment Method", "Amount", "Receipt Tag", "Notes")
                     .build())) {

            for (Expense e : expenses) {
                printer.printRecord(
                        e.getExpenseDate(),
                        e.getTitle(),
                        e.getCategory().getName(),
                        e.getPaymentMethod().name(),
                        e.getAmount(),
                        e.getReceiptTag() != null ? e.getReceiptTag() : "",
                        e.getNotes() != null ? e.getNotes() : ""
                );
            }
            printer.flush();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate CSV export", ex);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] exportToPdf(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount
    ) {
        List<Expense> expenses = expenseRepository.findAll(
                buildSpec(userId, search, categoryId, paymentMethod, startDate, endDate, minAmount, maxAmount, null),
                Sort.by(Sort.Direction.DESC, "expenseDate")
        );
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document document = new Document(PageSize.A4, 36, 36, 42, 36);
            PdfWriter.getInstance(document, out);
            document.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, new Color(79, 70, 229));
            Font subtitleFont = FontFactory.getFont(FontFactory.HELVETICA, 10, new Color(100, 116, 139));
            Font headerFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, Color.WHITE);
            Font cellFont = FontFactory.getFont(FontFactory.HELVETICA, 9, new Color(30, 41, 59));

            Paragraph title = new Paragraph("SpendWise — Expense Report", titleFont);
            document.add(title);
            Paragraph meta = new Paragraph(
                    "Student: " + user.getFullName() + " (" + user.getEmail() + ")  |  Currency: " + user.getCurrency()
                            + "  |  Generated: " + LocalDate.now(),
                    subtitleFont
            );
            meta.setSpacingAfter(14);
            document.add(meta);

            PdfPTable table = new PdfPTable(5);
            table.setWidthPercentage(100);
            table.setWidths(new float[]{1.4f, 3.0f, 1.8f, 1.5f, 1.4f});

            String[] headers = {"Date", "Title", "Category", "Method", "Amount"};
            for (String header : headers) {
                PdfPCell cell = new PdfPCell(new Phrase(header, headerFont));
                cell.setBackgroundColor(new Color(79, 70, 229));
                cell.setPadding(7);
                cell.setBorderColor(new Color(226, 232, 240));
                table.addCell(cell);
            }

            BigDecimal total = BigDecimal.ZERO;
            for (Expense e : expenses) {
                total = total.add(e.getAmount());
                table.addCell(createCell(e.getExpenseDate().toString(), cellFont, Element.ALIGN_LEFT));
                table.addCell(createCell(e.getTitle(), cellFont, Element.ALIGN_LEFT));
                table.addCell(createCell(e.getCategory().getName(), cellFont, Element.ALIGN_LEFT));
                table.addCell(createCell(e.getPaymentMethod().name(), cellFont, Element.ALIGN_LEFT));
                table.addCell(createCell(user.getCurrency() + " " + e.getAmount().toPlainString(), cellFont, Element.ALIGN_RIGHT));
            }

            document.add(table);

            Font summaryFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, new Color(15, 23, 42));
            Paragraph summary = new Paragraph(
                    "Total Expenses (" + expenses.size() + " items): " + user.getCurrency() + " " + total.toPlainString(),
                    summaryFont
            );
            summary.setSpacingBefore(12);
            summary.setAlignment(Element.ALIGN_RIGHT);
            document.add(summary);

            document.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate PDF export", ex);
        }
    }

    private PdfPCell createCell(String text, Font font, int alignment) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setPadding(6);
        cell.setHorizontalAlignment(alignment);
        cell.setBorderColor(new Color(226, 232, 240));
        return cell;
    }

    private Specification<Expense> buildSpec(
            Long userId,
            String search,
            Long categoryId,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            Boolean recurring
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("user").get("id"), userId));

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("notes"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("receiptTag"), "")), pattern)
                ));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("id"), categoryId));
            }
            if (paymentMethod != null) {
                predicates.add(cb.equal(root.get("paymentMethod"), paymentMethod));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("expenseDate"), startDate));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("expenseDate"), endDate));
            }
            if (minAmount != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("amount"), minAmount));
            }
            if (maxAmount != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("amount"), maxAmount));
            }
            if (recurring != null) {
                predicates.add(cb.equal(root.get("recurring"), recurring));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private void validateRecurringFields(ExpenseRequest request) {
        if (request.recurring() && request.recurringFrequency() == null) {
            throw new BadRequestException("Recurring frequency is required for recurring expenses");
        }
    }

    private LocalDate resolveNextDueDate(ExpenseRequest request) {
        if (!request.recurring()) {
            return null;
        }
        if (request.nextDueDate() != null) {
            return request.nextDueDate();
        }
        RecurringFrequency freq = request.recurringFrequency();
        return switch (freq) {
            case WEEKLY -> request.expenseDate().plusWeeks(1);
            case MONTHLY -> request.expenseDate().plusMonths(1);
            case YEARLY -> request.expenseDate().plusYears(1);
        };
    }
}
