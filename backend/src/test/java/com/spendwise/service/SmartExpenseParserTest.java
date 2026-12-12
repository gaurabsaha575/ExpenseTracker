package com.spendwise.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.dto.expense.SmartExpenseParseResponse;
import com.spendwise.entity.PaymentMethod;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SmartExpenseParserTest {

    @Test
    void parsesNaturalLanguageExpenseAccurately() {
        SmartExpenseParserService parser = new SmartExpenseParserService(null, new ObjectMapper());
        List<CategoryResponse> categories = List.of(
                new CategoryResponse(1L, "Food", "#F97316", "utensils", true),
                new CategoryResponse(2L, "Travel", "#0EA5E9", "bus", true),
                new CategoryResponse(3L, "Others", "#6B7280", "tag", true)
        );

        LocalDate today = LocalDate.of(2026, 12, 12);
        SmartExpenseParseResponse res = parser.parseRuleBased("250 auto to college UPI yesterday", categories, today);

        assertThat(res.amount()).isEqualByComparingTo("250");
        assertThat(res.categoryName()).isEqualTo("Travel");
        assertThat(res.paymentMethod()).isEqualTo(PaymentMethod.UPI);
        assertThat(res.expenseDate()).isEqualTo(today.minusDays(1));
        assertThat(res.confidence()).isGreaterThanOrEqualTo(0.8);
    }
}
