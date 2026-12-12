package com.spendwise.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.dto.expense.SmartExpenseParseResponse;
import com.spendwise.entity.PaymentMethod;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class SmartExpenseParserService {

    private static final Pattern AMOUNT_PATTERN = Pattern.compile("(?:₹|rs\\.?|inr)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)");

    private final CategoryService categoryService;
    private final ObjectMapper objectMapper;

    @Value("${app.llm.api-key:}")
    private String llmApiKey;

    public SmartExpenseParseResponse parse(Long userId, String rawText) {
        List<CategoryResponse> categories = categoryService.getAllCategories(userId);
        SmartExpenseParseResponse ruleResult = parseRuleBased(rawText, categories, LocalDate.now());

        if ((ruleResult.amount() == null || ruleResult.confidence() < 0.6)
                && llmApiKey != null && !llmApiKey.isBlank()) {
            SmartExpenseParseResponse llmResult = tryLlmFallback(rawText, categories);
            if (llmResult != null && llmResult.amount() != null) {
                return llmResult;
            }
        }
        return ruleResult;
    }

    public SmartExpenseParseResponse parseRuleBased(String rawText, List<CategoryResponse> categories, LocalDate referenceDate) {
        String text = rawText == null ? "" : rawText.trim();
        String lower = text.toLowerCase(Locale.ROOT);

        BigDecimal amount = extractAmount(lower);
        PaymentMethod method = detectPaymentMethod(lower);
        LocalDate date = detectDate(lower, referenceDate);
        CategoryResponse matched = matchCategory(lower, categories);

        if (matched == null && !categories.isEmpty()) {
            matched = categories.stream()
                    .filter(c -> c.name().equalsIgnoreCase("Others"))
                    .findFirst()
                    .orElse(categories.get(0));
        }

        String title = extractTitle(text, matched != null ? matched.name() : "Expense");
        double confidence = 0.3;
        if (amount != null && amount.compareTo(BigDecimal.ZERO) > 0) confidence += 0.4;
        if (matched != null && !matched.name().equalsIgnoreCase("Others")) confidence += 0.2;
        if (!title.endsWith(" Expense")) confidence += 0.1;

        return new SmartExpenseParseResponse(
                amount,
                title,
                matched != null ? matched.id() : null,
                matched != null ? matched.name() : "Others",
                method,
                date,
                Math.min(1.0, Math.round(confidence * 100.0) / 100.0),
                "RULE_BASED"
        );
    }

    private SmartExpenseParseResponse tryLlmFallback(String rawText, List<CategoryResponse> categories) {
        try {
            String catNames = String.join(", ", categories.stream().map(CategoryResponse::name).toList());
            String prompt = "Parse this student expense into JSON with keys: amount (number), title (string), category (one of: "
                    + catNames + "), paymentMethod (UPI|CARD|CASH|BANK_TRANSFER), daysAgo (int). Text: " + rawText;

            Map<String, Object> body = Map.of(
                    "model", "gpt-4o-mini",
                    "messages", List.of(Map.of("role", "user", "content", prompt)),
                    "temperature", 0.1
            );

            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.openai.com/v1/chat/completions"))
                    .header("Authorization", "Bearer " + llmApiKey)
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(10))
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();

            HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(resp.body());
                String content = root.path("choices").path(0).path("message").path("content").asText();
                String json = content.replaceAll("(?s).*?(\\{.*\\}).*", "$1");
                JsonNode parsed = objectMapper.readTree(json);
                BigDecimal amount = parsed.has("amount") ? new BigDecimal(parsed.get("amount").asText()) : null;
                String title = parsed.path("title").asText("Expense");
                String catName = parsed.path("category").asText("Others");
                PaymentMethod pm = PaymentMethod.valueOf(parsed.path("paymentMethod").asText("UPI").toUpperCase(Locale.ROOT));
                int daysAgo = parsed.path("daysAgo").asInt(0);
                CategoryResponse cat = categories.stream()
                        .filter(c -> c.name().equalsIgnoreCase(catName))
                        .findFirst()
                        .orElse(categories.isEmpty() ? null : categories.get(0));
                return new SmartExpenseParseResponse(
                        amount,
                        title,
                        cat != null ? cat.id() : null,
                        cat != null ? cat.name() : catName,
                        pm,
                        LocalDate.now().minusDays(Math.max(0, daysAgo)),
                        0.92,
                        "LLM"
                );
            }
        } catch (Exception ex) {
            log.debug("LLM fallback unavailable: {}", ex.getMessage());
        }
        return null;
    }

    private BigDecimal extractAmount(String lower) {
        Matcher m = AMOUNT_PATTERN.matcher(lower);
        if (m.find()) {
            try {
                return new BigDecimal(m.group(1).replace(",", ""));
            } catch (NumberFormatException ignored) {
            }
        }
        return null;
    }

    private PaymentMethod detectPaymentMethod(String lower) {
        if (containsWord(lower, "card") || containsWord(lower, "credit") || containsWord(lower, "debit")) return PaymentMethod.CARD;
        if (containsWord(lower, "cash")) return PaymentMethod.CASH;
        if (containsWord(lower, "bank") || containsWord(lower, "neft") || containsWord(lower, "imps") || containsWord(lower, "transfer")) {
            return PaymentMethod.BANK_TRANSFER;
        }
        return PaymentMethod.UPI;
    }

    private LocalDate detectDate(String lower, LocalDate ref) {
        if (containsWord(lower, "yesterday")) return ref.minusDays(1);
        if (containsWord(lower, "day before yesterday")) return ref.minusDays(2);
        return ref;
    }

    private CategoryResponse matchCategory(String lower, List<CategoryResponse> categories) {
        for (CategoryResponse c : categories) {
            if (containsWord(lower, c.name().toLowerCase(Locale.ROOT))) {
                return c;
            }
        }
        Map<String, List<String>> keywords = Map.of(
                "Food", List.of("food", "lunch", "dinner", "breakfast", "snack", "coffee", "tea", "chai", "zomato", "swiggy", "blinkit", "pizza", "biryani", "groceries", "canteen", "mess"),
                "Travel", List.of("travel", "bus", "train", "metro", "auto", "rickshaw", "cab", "uber", "ola", "rapido", "petrol", "fuel", "ticket", "flight"),
                "Books", List.of("book", "books", "stationery", "pen", "notebook", "course", "udemy", "xerox", "print", "textbook"),
                "Rent", List.of("rent", "hostel", "pg", "room", "electricity", "wifi", "internet", "recharge", "water"),
                "Entertainment", List.of("movie", "movies", "netflix", "spotify", "game", "party", "concert", "cinema", "pvr"),
                "Fees", List.of("fee", "fees", "tuition", "exam", "college", "semester", "registration"),
                "Health", List.of("medicine", "doctor", "pharmacy", "hospital", "gym", "clinic", "health")
        );
        for (Map.Entry<String, List<String>> entry : keywords.entrySet()) {
            if (entry.getValue().stream().anyMatch(kw -> containsWord(lower, kw))) {
                Optional<CategoryResponse> found = categories.stream()
                        .filter(c -> c.name().equalsIgnoreCase(entry.getKey()))
                        .findFirst();
                if (found.isPresent()) return found.get();
            }
        }
        return null;
    }

    private String extractTitle(String rawText, String fallbackCategory) {
        String cleaned = rawText
                .replaceAll("(?i)(?:₹|rs\\.?|inr)?\\s*\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?", " ")
                .replaceAll("(?i)\\b(?:i've|have|spent|spend|paid|pay|bought|buy|expense|rupees|rupee|bucks|on|for|via|by|through|using|upi|gpay|phonepe|paytm|card|cash|bank|transfer|today|yesterday|the|a|an|in|at|to)\\b", " ")
                .replaceAll("[.,!?;:\"'₹]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (cleaned.length() >= 2 && cleaned.length() <= 60) {
            return Character.toUpperCase(cleaned.charAt(0)) + cleaned.substring(1);
        }
        return fallbackCategory + " Expense";
    }

    private boolean containsWord(String text, String keyword) {
        return Pattern.compile("(?i)(?:^|[^a-z0-9])" + Pattern.quote(keyword) + "(?:$|[^a-z0-9])")
                .matcher(text)
                .find();
    }
}
