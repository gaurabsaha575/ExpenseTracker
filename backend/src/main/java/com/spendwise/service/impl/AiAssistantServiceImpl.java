package com.spendwise.service.impl;

import com.spendwise.dto.analytics.DashboardResponse;
import com.spendwise.dto.assistant.AssistantBriefingResponse;
import com.spendwise.dto.assistant.AssistantCommandRequest;
import com.spendwise.dto.assistant.AssistantCommandResponse;
import com.spendwise.dto.budget.BudgetRequest;
import com.spendwise.dto.budget.BudgetResponse;
import com.spendwise.dto.category.CategoryRequest;
import com.spendwise.dto.category.CategoryResponse;
import com.spendwise.dto.expense.ExpenseRequest;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.dto.income.IncomeRequest;
import com.spendwise.dto.income.IncomeResponse;
import com.spendwise.entity.PaymentMethod;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.service.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class AiAssistantServiceImpl implements AiAssistantService {

    private static final Pattern AMOUNT_PATTERN = Pattern.compile("(?:₹|rs\\.?|inr)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)");

    private final AnalyticsService analyticsService;
    private final BudgetService budgetService;
    private final ExpenseService expenseService;
    private final IncomeService incomeService;
    private final CategoryService categoryService;
    private final ExpenseRepository expenseRepository;

    @Override
    public AssistantBriefingResponse getBriefing(Long userId, String rawLang) {
        String lang = normalizeLang(rawLang);
        LocalDate now = LocalDate.now();
        LocalDate prev = now.minusMonths(1);

        DashboardResponse current = analyticsService.getDashboard(userId, now.getMonthValue(), now.getYear());
        DashboardResponse previous = analyticsService.getDashboard(userId, prev.getMonthValue(), prev.getYear());
        List<BudgetResponse> budgets = budgetService.getBudgetsForMonth(userId, now.getMonthValue(), now.getYear());

        List<com.spendwise.entity.Expense> todayExpenses =
                expenseRepository.findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(userId, now, now);
        BigDecimal todaySpent = todayExpenses.stream()
                .map(com.spendwise.entity.Expense::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        int todayCount = todayExpenses.size();

        BigDecimal budgetLimit = current.overallBudgetLimit() != null ? current.overallBudgetLimit() : BigDecimal.ZERO;
        BigDecimal remainingBudget = budgetLimit.subtract(current.totalSpent() != null ? current.totalSpent() : BigDecimal.ZERO);

        List<String> exceededCategories = new ArrayList<>();
        List<String> warningCategories = new ArrayList<>();

        for (BudgetResponse b : budgets) {
            String name = b.overall() ? overallLabel(lang) : (b.category() != null ? b.category().name() : "Category");
            if ("EXCEEDED_100".equals(b.alertLevel())) {
                exceededCategories.add(name);
            } else if ("WARNING_80".equals(b.alertLevel())) {
                warningCategories.add(name);
            }
        }

        boolean anyBudgetExceeded = !exceededCategories.isEmpty() || current.overallBudgetUsedPercent() >= 100.0;
        if (current.overallBudgetUsedPercent() >= 100.0 && !exceededCategories.contains(overallLabel(lang))) {
            exceededCategories.add(0, overallLabel(lang));
        }

        String spoken = buildBriefingMessage(
                lang,
                current.totalSpent(),
                previous.totalSpent(),
                current.spentChangePercent(),
                budgetLimit,
                current.overallBudgetUsedPercent(),
                current.topCategory() != null ? current.topCategory().categoryName() : null,
                exceededCategories,
                warningCategories
        );

        String openingGreeting = buildOpeningGreeting(
                lang,
                todaySpent,
                todayCount,
                budgetLimit,
                remainingBudget
        );

        return new AssistantBriefingResponse(
                spoken,
                spoken,
                openingGreeting,
                lang,
                todaySpent,
                todayCount,
                current.totalSpent(),
                previous.totalSpent(),
                current.spentChangePercent(),
                budgetLimit,
                remainingBudget,
                current.overallBudgetUsedPercent(),
                anyBudgetExceeded,
                exceededCategories,
                warningCategories
        );
    }

    @Override
    public AssistantCommandResponse processCommand(Long userId, AssistantCommandRequest request) {
        String lang = normalizeLang(request.lang());
        String rawText = request.text().trim();
        String lower = rawText.toLowerCase(Locale.ROOT);

        // 1. Navigation commands
        String navTarget = detectNavigation(lower);
        if (navTarget != null && !containsAny(lower, "add", "spent", "spend", "budget", "income", "create", "set", "increase", "decrease", "delete", "remove")) {
            String msg = navMessage(lang, navTarget);
            return new AssistantCommandResponse(msg, msg, lang, true, "NAVIGATE", navTarget, false, null);
        }

        // 2. Analytics / Query commands
        if (isAnalyticsQuery(lower)) {
            return handleAnalyticsQuery(userId, lang, lower);
        }

        // 3. Create / Delete Category commands
        if (containsAny(lower, "create category", "add category", "new category")) {
            return handleCreateCategory(userId, lang, rawText);
        }
        if (containsAny(lower, "delete category", "remove category")) {
            return handleDeleteCategory(userId, lang, rawText);
        }

        // 4. Budget commands (set / increase / decrease)
        if (containsAny(lower, "budget", "limit", "बजट", "ಬಜೆಟ್", "பட்ஜெட்", "బడ్జెట్")) {
            return handleBudgetCommand(userId, lang, lower);
        }

        // 5. Income / Allowance commands
        if (containsAny(lower, "income", "allowance", "salary", "stipend", "scholarship", "received", "earned", "credited", "pocket money", "कमाया", "मिला", "स्कॉलरशिप", "सैलरी")) {
            return handleIncomeCommand(userId, lang, rawText, lower);
        }

        // 6. Expense commands (explicit or implicit amount + item)
        BigDecimal amount = extractAmount(lower);
        if (amount != null && amount.compareTo(BigDecimal.ZERO) > 0) {
            return handleExpenseCommand(userId, lang, rawText, lower, amount);
        }

        // Fallback help
        String help = helpMessage(lang);
        return new AssistantCommandResponse(help, help, lang, false, "UNKNOWN", null, false, null);
    }

    private AssistantCommandResponse handleBudgetCommand(Long userId, String lang, String lower) {
        BigDecimal amount = extractAmount(lower);
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            String msg = askAmountMessage(lang, "budget");
            return new AssistantCommandResponse(msg, msg, lang, false, "BUDGET_NEEDS_AMOUNT", null, false, null);
        }

        boolean isIncrease = containsAny(lower, "increase", "raise", "add", "up", "more", "बढ़ा", "बढा", "ಹೆಚ್ಚಿಸು", "அதிகரி", "పెంచు");
        boolean isDecrease = containsAny(lower, "decrease", "reduce", "lower", "cut", "less", "minus", "कम", "घटा", "ಕಡಿಮೆ", "குறை", "తగ్గించు");
        boolean isOverall = containsAny(lower, "overall", "total", "monthly", "full", "all", "मासिक", "कुल");

        List<CategoryResponse> categories = categoryService.getAllCategories(userId);
        CategoryResponse matchedCategory = isOverall ? null : matchCategory(lower, categories);
        Long categoryId = matchedCategory != null ? matchedCategory.id() : null;

        LocalDate now = LocalDate.now();
        List<BudgetResponse> existingBudgets = budgetService.getBudgetsForMonth(userId, now.getMonthValue(), now.getYear());

        BigDecimal currentLimit = BigDecimal.ZERO;
        for (BudgetResponse b : existingBudgets) {
            if (categoryId == null && b.overall()) {
                currentLimit = b.amountLimit();
                break;
            } else if (categoryId != null && b.category() != null && categoryId.equals(b.category().id())) {
                currentLimit = b.amountLimit();
                break;
            }
        }

        if (categoryId == null && currentLimit.compareTo(BigDecimal.ZERO) == 0) {
            DashboardResponse dash = analyticsService.getDashboard(userId, now.getMonthValue(), now.getYear());
            currentLimit = dash.overallBudgetLimit() != null ? dash.overallBudgetLimit() : BigDecimal.ZERO;
        }

        BigDecimal newLimit;
        if (isIncrease) {
            newLimit = currentLimit.add(amount);
        } else if (isDecrease) {
            newLimit = currentLimit.subtract(amount);
            if (newLimit.compareTo(BigDecimal.ONE) < 0) {
                newLimit = BigDecimal.ONE;
            }
        } else {
            newLimit = amount;
        }

        BudgetResponse saved = budgetService.upsertBudget(
                userId,
                new BudgetRequest(categoryId, now.getMonthValue(), now.getYear(), newLimit)
        );

        String targetName = matchedCategory != null ? matchedCategory.name() : overallLabel(lang);
        boolean exceeded = "EXCEEDED_100".equals(saved.alertLevel());
        String msg = budgetUpdatedMessage(lang, targetName, newLimit, exceeded);
        return new AssistantCommandResponse(msg, msg, lang, true, "BUDGET_UPDATED", null, exceeded, saved);
    }

    private AssistantCommandResponse handleIncomeCommand(Long userId, String lang, String rawText, String lower) {
        BigDecimal amount = extractAmount(lower);
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            String msg = askAmountMessage(lang, "income");
            return new AssistantCommandResponse(msg, msg, lang, false, "INCOME_NEEDS_AMOUNT", null, false, null);
        }

        String source = "Allowance";
        if (lower.contains("scholarship") || lower.contains("स्कॉलरशिप")) source = "Scholarship";
        else if (lower.contains("stipend")) source = "Stipend";
        else if (lower.contains("freelance")) source = "Freelance";
        else if (lower.contains("salary") || lower.contains("सैलरी")) source = "Salary";
        else if (lower.contains("pocket money")) source = "Pocket Money";

        LocalDate date = containsAny(lower, "yesterday", "कल") ? LocalDate.now().minusDays(1) : LocalDate.now();
        boolean recurring = containsAny(lower, "monthly", "every month", "recurring");

        IncomeResponse saved = incomeService.createIncome(
                userId,
                new IncomeRequest(source, amount, date, recurring, "Added via Voice AI: " + rawText)
        );

        String msg = incomeAddedMessage(lang, source, amount);
        return new AssistantCommandResponse(msg, msg, lang, true, "INCOME_ADDED", null, false, saved);
    }

    private AssistantCommandResponse handleExpenseCommand(Long userId, String lang, String rawText, String lower, BigDecimal amount) {
        List<CategoryResponse> categories = categoryService.getAllCategories(userId);
        CategoryResponse category = matchCategory(lower, categories);
        LocalDate date = containsAny(lower, "yesterday", "कल") ? LocalDate.now().minusDays(1) : LocalDate.now();
        boolean recurring = containsAny(lower, "monthly", "weekly", "yearly", "recurring", "every month");
        String title = extractExpenseTitle(rawText, category != null ? category.name() : "General");

        if (category == null) {
            if (!title.equalsIgnoreCase("General") && !title.equalsIgnoreCase("General Expense") && title.split("\\s+").length <= 2) {
                CategoryRequest autoCat = buildSmartCategoryRequest(title, lower);
                category = categories.stream()
                        .filter(c -> c.name().equalsIgnoreCase(autoCat.name()))
                        .findFirst()
                        .orElseGet(() -> categoryService.createCategory(userId, autoCat));
            } else if (!categories.isEmpty()) {
                category = categories.stream()
                        .filter(c -> c.name().equalsIgnoreCase("Others"))
                        .findFirst()
                        .orElse(categories.get(0));
            }
        }
        if (category == null) {
            String msg = "No categories found. Please create a category first.";
            return new AssistantCommandResponse(msg, msg, lang, false, "ERROR", null, false, null);
        }

        PaymentMethod paymentMethod = detectPaymentMethod(lower);

        ExpenseResponse saved = expenseService.createExpense(
                userId,
                new ExpenseRequest(
                        category.id(),
                        title,
                        amount,
                        date,
                        paymentMethod,
                        "Added via Voice AI",
                        null,
                        recurring,
                        null,
                        null
                )
        );

        // Check budget status after adding expense
        LocalDate now = LocalDate.now();
        List<BudgetResponse> budgets = budgetService.getBudgetsForMonth(userId, now.getMonthValue(), now.getYear());
        boolean exceeded = false;
        String exceededName = null;
        for (BudgetResponse b : budgets) {
            if ("EXCEEDED_100".equals(b.alertLevel())) {
                if (b.overall() || (b.category() != null && b.category().id().equals(category.id()))) {
                    exceeded = true;
                    exceededName = b.overall() ? overallLabel(lang) : b.category().name();
                    break;
                }
            }
        }

        String msg = expenseAddedMessage(lang, title, amount, category.name(), paymentMethod.name(), exceeded, exceededName);
        return new AssistantCommandResponse(msg, msg, lang, true, "EXPENSE_ADDED", null, exceeded, saved);
    }

    private AssistantCommandResponse handleCreateCategory(Long userId, String lang, String rawText) {
        String cleaned = rawText.replaceAll("(?i).*(?:create|add|new)\\s+category\\s+(?:named|called)?\\s*", "")
                .replaceAll("[.,!?]+$", "")
                .trim();
        if (cleaned.length() < 2) {
            String msg = "Please tell me the category name to create.";
            return new AssistantCommandResponse(msg, msg, lang, false, "CATEGORY_NEEDS_NAME", null, false, null);
        }
        String name = capitalize(cleaned.split("\\s+")[0]);
        CategoryRequest req = buildSmartCategoryRequest(name, name.toLowerCase(Locale.ROOT));
        CategoryResponse created = categoryService.createCategory(userId, req);
        String msg = categoryCreatedMessage(lang, created.name());
        return new AssistantCommandResponse(msg, msg, lang, true, "CATEGORY_CREATED", "/categories", false, created);
    }

    private AssistantCommandResponse handleDeleteCategory(Long userId, String lang, String rawText) {
        String cleaned = rawText.replaceAll("(?i).*(?:delete|remove)\\s+category\\s+(?:named|called)?\\s*", "")
                .replaceAll("[.,!?]+$", "")
                .trim();
        if (cleaned.length() < 2) {
            String msg = "Please tell me which category name to delete.";
            return new AssistantCommandResponse(msg, msg, lang, false, "CATEGORY_NEEDS_NAME", "/categories", false, null);
        }
        List<CategoryResponse> categories = categoryService.getAllCategories(userId);
        Optional<CategoryResponse> match = categories.stream()
                .filter(c -> c.name().equalsIgnoreCase(cleaned) || cleaned.toLowerCase(Locale.ROOT).contains(c.name().toLowerCase(Locale.ROOT)))
                .findFirst();
        if (match.isEmpty()) {
            String msg = "I could not find a category named " + cleaned + ".";
            return new AssistantCommandResponse(msg, msg, lang, false, "CATEGORY_NOT_FOUND", "/categories", false, null);
        }
        CategoryResponse target = match.get();
        if (target.defaultCategory()) {
            String msg = target.name() + " is a default system category and cannot be deleted.";
            return new AssistantCommandResponse(msg, msg, lang, false, "CATEGORY_DEFAULT", "/categories", false, null);
        }
        categoryService.deleteCategory(userId, target.id());
        String msg = "Deleted custom category " + target.name() + ".";
        return new AssistantCommandResponse(msg, msg, lang, true, "CATEGORY_DELETED", "/categories", false, target);
    }

    private AssistantCommandResponse handleAnalyticsQuery(Long userId, String lang, String lower) {
        AssistantBriefingResponse briefing = getBriefing(userId, lang);
        if (containsAny(lower, "savings", "balance", "left", "remaining")) {
            LocalDate now = LocalDate.now();
            DashboardResponse dash = analyticsService.getDashboard(userId, now.getMonthValue(), now.getYear());
            String msg = balanceSummaryMessage(lang, dash.totalIncome(), dash.totalSpent(), dash.remainingBalance());
            return new AssistantCommandResponse(msg, msg, lang, false, "ANALYTICS_QUERY", null, briefing.anyBudgetExceeded(), dash);
        }
        return new AssistantCommandResponse(
                briefing.displayText(),
                briefing.spokenText(),
                lang,
                false,
                "ANALYTICS_QUERY",
                null,
                briefing.anyBudgetExceeded(),
                briefing
        );
    }

    // --- Matching & Extraction Helpers ---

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

    private CategoryResponse matchCategory(String lower, List<CategoryResponse> categories) {
        for (CategoryResponse c : categories) {
            if (containsWord(lower, c.name().toLowerCase(Locale.ROOT))) {
                return c;
            }
        }
        Map<String, List<String>> keywords = Map.of(
                "Food", List.of("food", "lunch", "dinner", "breakfast", "brunch", "snack", "snacks", "coffee", "tea", "chai", "juice", "milk", "bread", "eggs", "fruits", "vegetables", "groceries", "grocery", "zomato", "swiggy", "blinkit", "zepto", "instamart", "bigbasket", "restaurant", "cafe", "dhaba", "pizza", "burger", "biryani", "dosa", "idli", "maggi", "noodles", "canteen", "mess", "bakery", "cake", "खाना", "चाय", "कॉफी", "नाश्ता", "ಆಹಾರ", "உணவு", "భోజనం"),
                "Travel", List.of("travel", "bus", "train", "metro", "auto", "rickshaw", "cab", "taxi", "uber", "ola", "rapido", "flight", "petrol", "diesel", "fuel", "ticket", "pass", "toll", "parking", "bike", "scooter", "irctc", "यात्रा", "बस", "ऑटो", "ಪ್ರಯಾಣ", "பயணம்", "ప్రయాణం"),
                "Books", List.of("book", "books", "textbook", "textbooks", "stationery", "pen", "pens", "pencil", "notebook", "notebooks", "diary", "register", "folder", "course", "udemy", "coursera", "xerox", "photocopy", "print", "printout", "binding", "calculator", "किताब", "ಪುಸ್ತಕ", "புத்தகம்", "పుస్తకం"),
                "Rent", List.of("rent", "hostel", "pg", "room", "flat", "apartment", "electricity", "power", "wifi", "internet", "broadband", "recharge", "jio", "airtel", "water", "cylinder", "maintenance", "किराया", "ಬಾಡಿಗೆ", "வாடகை", "అద్దె"),
                "Entertainment", List.of("movie", "movies", "netflix", "prime", "hotstar", "spotify", "youtube", "game", "games", "gaming", "party", "outing", "concert", "cinema", "theatre", "pvr", "inox", "bookmyshow", "मूवी", "ಸಿನಿமா", "திரைப்படம்", "సినిమా"),
                "Fees", List.of("fee", "fees", "tuition", "exam", "examination", "college", "university", "semester", "registration", "admission", "workshop", "hackathon", "फीस", "ಶುಲ್ಕ", "கட்டணம்", "ఫీజు"),
                "Health", List.of("medicine", "medicines", "tablet", "tablets", "syrup", "doctor", "pharmacy", "medical", "chemist", "hospital", "clinic", "checkup", "dental", "dentist", "spectacles", "glasses", "gym", "fitness", "protein", "health", "दवाई", "ಆರೋಗ್ಯ", "மருத்துவம்", "ఆరోగ్యం")
        );

        for (Map.Entry<String, List<String>> entry : keywords.entrySet()) {
            if (entry.getValue().stream().anyMatch(kw -> containsWord(lower, kw))) {
                Optional<CategoryResponse> found = categories.stream()
                        .filter(c -> c.name().equalsIgnoreCase(entry.getKey()))
                        .findFirst();
                if (found.isPresent()) {
                    return found.get();
                }
            }
        }
        return null;
    }

    private CategoryRequest buildSmartCategoryRequest(String title, String lower) {
        if (containsAnyWord(lower, "utensil", "utensils", "kitchen", "cookware", "crockery", "pan", "pots", "plate", "plates", "spoon", "spoons", "vessel", "vessels")) {
            String name = containsWord(lower, "utensils") || containsWord(lower, "utensil") ? "Utensils" : "Kitchen";
            return new CategoryRequest(name, "#F97316", "utensils");
        }
        if (containsAnyWord(lower, "clothes", "clothing", "shirt", "tshirt", "jeans", "shoes", "sneakers", "dress", "jacket", "bag", "watch", "shopping", "myntra", "ajio", "amazon", "flipkart")) {
            return new CategoryRequest("Shopping", "#EC4899", "shopping-bag");
        }
        if (containsAnyWord(lower, "laptop", "phone", "mobile", "charger", "earphones", "headphones", "airpods", "mouse", "keyboard", "cable", "adapter", "electronics", "gadget")) {
            return new CategoryRequest("Electronics", "#3B82F6", "laptop");
        }
        if (containsAnyWord(lower, "haircut", "salon", "barber", "skincare", "shampoo", "soap", "cosmetics", "grooming", "parlour")) {
            return new CategoryRequest("Personal Care", "#14B8A6", "sparkles");
        }
        if (containsAnyWord(lower, "laundry", "detergent", "cleaning", "broom", "mop", "bucket", "household")) {
            return new CategoryRequest("Household", "#6366F1", "home");
        }
        String catName = title.length() > 60 ? title.substring(0, 60) : title;
        return new CategoryRequest(catName, "#8B5CF6", "tag");
    }

    private boolean containsAnyWord(String text, String... words) {
        for (String w : words) {
            if (containsWord(text, w)) return true;
        }
        return false;
    }

    private boolean containsWord(String text, String keyword) {
        if (keyword == null || keyword.isEmpty()) return false;
        boolean ascii = keyword.chars().allMatch(c -> c < 128);
        if (!ascii) {
            return text.contains(keyword);
        }
        return Pattern.compile("(?i)(?:^|[^a-z0-9])" + Pattern.quote(keyword) + "(?:$|[^a-z0-9])")
                .matcher(text)
                .find();
    }

    private PaymentMethod detectPaymentMethod(String lower) {
        if (containsAny(lower, "card", "credit", "debit", "कार्ड")) return PaymentMethod.CARD;
        if (containsAny(lower, "cash", "नकद", "नगद")) return PaymentMethod.CASH;
        if (containsAny(lower, "bank", "transfer", "neft", "imps", "rtgs")) return PaymentMethod.BANK_TRANSFER;
        return PaymentMethod.UPI;
    }

    private String extractExpenseTitle(String rawText, String fallbackCategory) {
        String cleaned = rawText
                .replaceAll("(?i)(?:₹|rs\\.?|inr)?\\s*\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?", " ")
                .replaceAll("(?i)\\b(?:i've|i'm|i'll|we've|have|has|had|just|add|spent|spend|spen|paid|pay|bought|buy|expense|rupees|rupee|bucks|on|for|via|by|through|using|upi|gpay|phonepe|paytm|card|cash|bank|transfer|today|yesterday|please|bro|i|my|me|the|a|an|in|at|to)\\b", " ")
                .replaceAll("[.,!?;:\"'₹]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (cleaned.length() >= 2 && cleaned.length() <= 60) {
            return capitalize(cleaned);
        }
        return fallbackCategory + " Expense";
    }

    private String detectNavigation(String lower) {
        if (containsAny(lower, "dashboard", "home")) return "/dashboard";
        if (containsAny(lower, "expense", "expenses", "transactions")) return "/expenses";
        if (containsAny(lower, "income", "allowance")) return "/income";
        if (containsAny(lower, "budget", "budgets")) return "/budgets";
        if (containsAny(lower, "categor")) return "/categories";
        if (containsAny(lower, "report", "reports", "analytics")) return "/reports";
        if (containsAny(lower, "setting", "settings", "profile")) return "/settings";
        return null;
    }

    private boolean isAnalyticsQuery(String lower) {
        return containsAny(lower, "how much", "total spent", "spending", "compare", "last month", "other month",
                "summary", "analyze", "analyse", "analysis", "status", "savings", "balance", "remaining",
                "कितना खर्च", "पिछले महीने", "बजट कैसा", "ವಿಶ್ಲೇಷಣೆ", "பகுப்பாய்வு", "విశ్లేషణ");
    }

    private boolean containsAny(String text, String... needles) {
        for (String n : needles) {
            if (text.contains(n)) return true;
        }
        return false;
    }

    private String capitalize(String s) {
        if (s == null || s.isEmpty()) return s;
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private String fmt(BigDecimal val) {
        if (val == null) return "0";
        BigDecimal scaled = val.setScale(2, RoundingMode.HALF_UP);
        if (scaled.stripTrailingZeros().scale() <= 0) {
            return scaled.toBigInteger().toString();
        }
        return scaled.toPlainString();
    }

    private String normalizeLang(String lang) {
        if (lang == null || lang.isBlank()) return "en";
        String l = lang.toLowerCase(Locale.ROOT).trim();
        if (l.startsWith("hi")) return "hi";
        if (l.startsWith("kn")) return "kn";
        if (l.startsWith("ta")) return "ta";
        if (l.startsWith("te")) return "te";
        return "en";
    }

    private String overallLabel(String lang) {
        return switch (lang) {
            case "hi" -> "कुल मासिक बजट";
            case "kn" -> "ಒಟ್ಟು ಮಾಸಿಕ ಬಜೆಟ್";
            case "ta" -> "மொத்த மாதாந்திர பட்ஜெட்";
            case "te" -> "మొత్తం నెలవారీ బడ్జెట్";
            default -> "Overall Monthly Budget";
        };
    }

    // --- Localized Natural Voice Builders ---

    private String buildOpeningGreeting(
            String lang,
            BigDecimal todaySpent,
            int todayCount,
            BigDecimal budgetLimit,
            BigDecimal remainingBudget
    ) {
        String today = fmt(todaySpent);
        boolean hasBudget = budgetLimit != null && budgetLimit.compareTo(BigDecimal.ZERO) > 0;
        boolean exceeded = hasBudget && remainingBudget.compareTo(BigDecimal.ZERO) < 0;
        String left = fmt(remainingBudget.abs());

        return switch (lang) {
            case "hi" -> {
                String budgetPart = !hasBudget
                        ? "आपने अभी तक मासिक बजट सेट नहीं किया है।"
                        : exceeded
                            ? "सावधान, आपका मासिक बजट " + left + " रुपये से अधिक हो गया है।"
                            : "आपका शेष मासिक बजट " + left + " रुपये बचा है।";
                yield "नमस्ते! आज आपने " + todayCount + " खर्चों में कुल " + today + " रुपये खर्च किए हैं। "
                        + budgetPart + " बताइए, आप क्या करना चाहेंगे—खर्च जोड़ना, हटाना, आय जोड़ना, या एनालिटिक्स देखना?";
            }
            case "kn" -> {
                String budgetPart = !hasBudget
                        ? "ನೀವು ಇನ್ನೂ ಮಾಸಿಕ ಬಜೆಟ್ ಅನ್ನು ಹೊಂದಿಸಿಲ್ಲ."
                        : exceeded
                            ? "ಎಚ್ಚರಿಕೆ, ನಿಮ್ಮ ಮಾಸಿಕ ಬಜೆಟ್ " + left + " ರೂಪಾಯಿ ಮೀರಿದೆ."
                            : "ನಿಮ್ಮ ಉಳಿದ ಮಾಸಿಕ ಬಜೆಟ್ " + left + " ರೂಪಾಯಿ ಇದೆ.";
                yield "ನಮಸ್ಕಾರ! ಇಂದು ನೀವು " + today + " ರೂಪಾಯಿ ಖರ್ಚು ಮಾಡಿದ್ದೀರಿ. "
                        + budgetPart + " ನೀವು ವೆಚ್ಚವನ್ನು ಸೇರಿಸಲು, ಅಳಿಸಲು, ಆದಾಯ ಸೇರಿಸಲು ಅಥವಾ ಅನಾಲಿಟಿಕ್ಸ್ ನೋಡಲು ಬಯಸುವಿರಾ?";
            }
            case "ta" -> {
                String budgetPart = !hasBudget
                        ? "நீங்கள் இன்னும் மாதாந்திர பட்ஜெட் அமைக்கவில்லை."
                        : exceeded
                            ? "எச்சரிக்கை, உங்கள் மாதாந்திர பட்ஜெட் " + left + " ரூபாய் தாண்டிவிட்டது."
                            : "உங்கள் மீதமுள்ள மாதாந்திர பட்ஜெட் " + left + " ரூபாய்.";
                yield "வணக்கம்! இன்று நீங்கள் " + today + " ரூபாய் செலவு செய்துள்ளீர்கள். "
                        + budgetPart + " செலவைச் சேர்க்க வேண்டுமா, நீக்க வேண்டுமா, வருமானம் சேர்க்க வேண்டுமா, அல்லது பகுப்பாய்வைப் பார்க்க வேண்டுமா?";
            }
            case "te" -> {
                String budgetPart = !hasBudget
                        ? "మీరు ఇంకా నెలవారీ బడ్జెట్ సెట్ చేయలేదు."
                        : exceeded
                            ? "హెచ్చరిక, మీ నెలవారీ బడ్జెట్ " + left + " రూపాయలు మించిపోయింది."
                            : "మీ మిగిలిన నెలవారీ బడ్జెట్ " + left + " రూపాయలు.";
                yield "నమస్కారం! ఈరోజు మీరు " + today + " రూపాయలు ఖర్చు చేశారు. "
                        + budgetPart + " మీరు ఖర్చు జోడించాలా, తొలగించాలా, ఆదాయం జోడించాలా లేదా అనలిటిక్స్ చూడాలా?";
            }
            default -> {
                String budgetPart = !hasBudget
                        ? "No monthly budget is set yet."
                        : exceeded
                            ? "Alert: your monthly budget is exceeded by " + left + " rupees."
                            : "Your remaining monthly budget is " + left + " rupees.";
                yield "Hello! Today you have spent " + today + " rupees across " + todayCount + (todayCount == 1 ? " transaction. " : " transactions. ")
                        + budgetPart + " What would you like to do—add an expense, delete an entry, update income and allowance, or check analytics?";
            }
        };
    }

    private String buildBriefingMessage(
            String lang,
            BigDecimal currentSpent,
            BigDecimal prevSpent,
            double changePercent,
            BigDecimal budgetLimit,
            double budgetUsedPercent,
            String topCategory,
            List<String> exceeded,
            List<String> warnings
    ) {
        String cur = fmt(currentSpent);
        String prev = fmt(prevSpent);
        long pct = Math.round(Math.abs(changePercent));
        long bPct = Math.round(budgetUsedPercent);

        return switch (lang) {
            case "hi" -> {
                StringBuilder sb = new StringBuilder();
                sb.append("नमस्ते! मैं आपकी SpendWise AI असिस्टेंट हूँ। ");
                sb.append("इस महीने आपने ").append(cur).append(" रुपये खर्च किए हैं, ");
                if (prevSpent.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("जो पिछले महीने के ").append(prev).append(" रुपये से ")
                      .append(pct).append("% ").append(changePercent >= 0 ? "ज़्यादा" : "कम").append(" है। ");
                } else {
                    sb.append("और पिछले महीने से तुलना करने पर यह आपकी ताज़ा रिपोर्ट है। ");
                }
                if (topCategory != null) {
                    sb.append("आपका सबसे ज़्यादा खर्च ").append(topCategory).append(" पर हुआ है। ");
                }
                if (!exceeded.isEmpty()) {
                    sb.append("सावधान! आपका मासिक बजट पूरा हो चुका है और सीमा से अधिक खर्च हो गया है: ")
                      .append(String.join(", ", exceeded)).append("। कृपया खर्च पर नियंत्रण रखें।");
                } else if (!warnings.isEmpty()) {
                    sb.append("ध्यान दें, आप अपने बजट की 80% सीमा के करीब हैं: ").append(String.join(", ", warnings)).append("।");
                } else if (budgetLimit != null && budgetLimit.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("आपका मासिक बजट ").append(bPct).append("% उपयोग हुआ है और सब कुछ नियंत्रण में है।");
                }
                yield sb.toString();
            }
            case "kn" -> {
                StringBuilder sb = new StringBuilder();
                sb.append("ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ SpendWise AI ಸಹಾಯಕಿ. ");
                sb.append("ಈ ತಿಂಗಳು ನೀವು ").append(cur).append(" ರೂಪಾಯಿ ಖರ್ಚು ಮಾಡಿದ್ದೀರಿ. ");
                if (prevSpent.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("ಕಳೆದ ತಿಂಗಳ ").append(prev).append(" ರೂಪಾಯಿಗೆ ಹೋಲಿಸಿದರೆ ಇದು ")
                      .append(pct).append("% ").append(changePercent >= 0 ? "ಹೆಚ್ಚು" : "ಕಡಿಮೆ").append(" ಇದೆ. ");
                }
                if (!exceeded.isEmpty()) {
                    sb.append("ಎಚ್ಚರಿಕೆ! ನಿಮ್ಮ ಮಾಸಿಕ ಬಜೆಟ್ ಮಿತಿ ಮೀರಿದೆ: ").append(String.join(", ", exceeded)).append(". ದಯವಿಟ್ಟು ಖರ್ಚನ್ನು ನಿಯಂತ್ರಿಸಿ.");
                } else if (!warnings.isEmpty()) {
                    sb.append("ಗಮನಿಸಿ, ನಿಮ್ಮ ಬಜೆಟ್ 80% ತಲುಪಿದೆ: ").append(String.join(", ", warnings)).append(".");
                } else if (budgetLimit != null && budgetLimit.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("ನಿಮ್ಮ ಮಾಸಿಕ ಬಜೆಟ್ ").append(bPct).append("% ಬಳಕೆಯಾಗಿದೆ.");
                }
                yield sb.toString();
            }
            case "ta" -> {
                StringBuilder sb = new StringBuilder();
                sb.append("வணக்கம்! நான் உங்கள் SpendWise AI உதவியாளர். ");
                sb.append("இந்த மாதம் நீங்கள் ").append(cur).append(" ரூபாய் செலவு செய்துள்ளீர்கள். ");
                if (prevSpent.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("கடந்த மாதத்தின் ").append(prev).append(" ரூபாயை விட இது ")
                      .append(pct).append("% ").append(changePercent >= 0 ? "அதிகம்" : "குறைவு").append(". ");
                }
                if (!exceeded.isEmpty()) {
                    sb.append("எச்சரிக்கை! உங்கள் மாதாந்திர பட்ஜெட் வரம்பை தாண்டிவிட்டது: ").append(String.join(", ", exceeded)).append(". தயவுசெய்து செலவை கட்டுப்படுத்துங்கள்.");
                } else if (!warnings.isEmpty()) {
                    sb.append("கவனம், உங்கள் பட்ஜெட் 80% ஐ எட்டியுள்ளது: ").append(String.join(", ", warnings)).append(".");
                } else if (budgetLimit != null && budgetLimit.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("உங்கள் மாதாந்திர பட்ஜெட் ").append(bPct).append("% பயன்படுத்தப்பட்டுள்ளது.");
                }
                yield sb.toString();
            }
            case "te" -> {
                StringBuilder sb = new StringBuilder();
                sb.append("నమస్కారం! నేను మీ SpendWise AI సహాయకురాలిని. ");
                sb.append("ఈ నెలలో మీరు ").append(cur).append(" రూపాయలు ఖర్చు చేశారు. ");
                if (prevSpent.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("గత నెల ").append(prev).append(" రూపాయలతో పోలిస్తే ఇది ")
                      .append(pct).append("% ").append(changePercent >= 0 ? "ఎక్కువ" : "తక్కువ").append(". ");
                }
                if (!exceeded.isEmpty()) {
                    sb.append("హెచ్చరిక! మీ నెలవారీ బడ్జెట్ పరిమితి దాటిపోయింది: ").append(String.join(", ", exceeded)).append(". దయచేసి ఖర్చులను తగ్గించుకోండి.");
                } else if (!warnings.isEmpty()) {
                    sb.append("గమనిక, మీ బడ్జెట్ 80% చేరుకుంది: ").append(String.join(", ", warnings)).append(".");
                } else if (budgetLimit != null && budgetLimit.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("మీ నెలవారీ బడ్జెట్ ").append(bPct).append("% ఉపయోగించబడింది.");
                }
                yield sb.toString();
            }
            default -> {
                StringBuilder sb = new StringBuilder();
                sb.append("Namaste! I am your SpendWise AI assistant. ");
                sb.append("This month you have spent ").append(cur).append(" rupees, ");
                if (prevSpent.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("which is ").append(pct).append("% ")
                      .append(changePercent >= 0 ? "higher" : "lower")
                      .append(" than last month's ").append(prev).append(" rupees. ");
                } else {
                    sb.append("with no recorded spending last month. ");
                }
                if (topCategory != null) {
                    sb.append("Your highest spending is in ").append(topCategory).append(". ");
                }
                if (!exceeded.isEmpty()) {
                    sb.append("Alert! You have exceeded your monthly budget on: ")
                      .append(String.join(", ", exceeded)).append(". Please review your spending.");
                } else if (!warnings.isEmpty()) {
                    sb.append("Heads up, you have reached over 80% of your budget on: ")
                      .append(String.join(", ", warnings)).append(".");
                } else if (budgetLimit != null && budgetLimit.compareTo(BigDecimal.ZERO) > 0) {
                    sb.append("You have used ").append(bPct).append("% of your overall monthly budget and everything is on track.");
                }
                yield sb.toString();
            }
        };
    }

    private String expenseAddedMessage(String lang, String title, BigDecimal amount, String category, String method, boolean exceeded, String exceededName) {
        String amt = fmt(amount);
        String alert = switch (lang) {
            case "hi" -> exceeded ? " सावधान! आपका " + exceededName + " बजट सीमा से अधिक हो गया है।" : "";
            case "kn" -> exceeded ? " ಎಚ್ಚರಿಕೆ! ನಿಮ್ಮ " + exceededName + " ಬಜೆಟ್ ಮಿತಿ ಮೀರಿದೆ." : "";
            case "ta" -> exceeded ? " எச்சரிக்கை! உங்கள் " + exceededName + " பட்ஜெட் வரம்பை தாண்டிவிட்டது." : "";
            case "te" -> exceeded ? " హెచ్చరిక! మీ " + exceededName + " బడ్జెట్ పరిమితి దాటింది." : "";
            default -> exceeded ? " Alert! Your " + exceededName + " budget has now been exceeded." : "";
        };

        return switch (lang) {
            case "hi" -> "ठीक है, मैंने " + category + " कैटेगरी में " + title + " के लिए " + amt + " रुपये (" + method + ") जोड़ दिए हैं।" + alert;
            case "kn" -> "ಸರಿ, " + category + " ವಿಭಾಗದಲ್ಲಿ " + title + " ಗಾಗಿ " + amt + " ರೂಪಾಯಿ ಖರ್ಚನ್ನು ಸೇರಿಸಲಾಗಿದೆ." + alert;
            case "ta" -> "சரி, " + category + " பிரிவில் " + title + " க்காக " + amt + " ரூபாய் செலவு சேர்க்கப்பட்டது." + alert;
            case "te" -> "సరే, " + category + " విభాగంలో " + title + " కోసం " + amt + " రూపాయల ఖర్చును జోడించాను." + alert;
            default -> "Done! Added " + amt + " rupees for " + title + " under " + category + " via " + method + "." + alert;
        };
    }

    private String budgetUpdatedMessage(String lang, String target, BigDecimal newLimit, boolean exceeded) {
        String amt = fmt(newLimit);
        return switch (lang) {
            case "hi" -> target + " का मासिक बजट " + amt + " रुपये सेट कर दिया गया है।" + (exceeded ? " ध्यान दें, आपका खर्च अभी भी इस सीमा से अधिक है।" : "");
            case "kn" -> target + " ಮಾಸಿಕ ಬಜೆಟ್ ಅನ್ನು " + amt + " ರೂಪಾಯಿಗೆ ನವೀಕರಿಸಲಾಗಿದೆ.";
            case "ta" -> target + " மாதாந்திர பட்ஜெட் " + amt + " ரூபாயாக புதுப்பிக்கப்பட்டது.";
            case "te" -> target + " నెలవారీ బడ్జెట్ " + amt + " రూపాయలకు అప్‌డేట్ చేయబడింది.";
            default -> "Updated " + target + " to " + amt + " rupees for this month." + (exceeded ? " Note: your spending is still above this limit." : "");
        };
    }

    private String incomeAddedMessage(String lang, String source, BigDecimal amount) {
        String amt = fmt(amount);
        return switch (lang) {
            case "hi" -> "बढ़िया! " + source + " से " + amt + " रुपये की आय जोड़ दी गई है।";
            case "kn" -> "ಸರಿ, " + source + " ನಿಂದ " + amt + " ರೂಪಾಯಿ ಆದಾಯವನ್ನು ಸೇರಿಸಲಾಗಿದೆ.";
            case "ta" -> "சரி, " + source + " மூலம் " + amt + " ரூபாய் வருமானம் சேர்க்கப்பட்டது.";
            case "te" -> "సరే, " + source + " నుండి " + amt + " రూపాయల ఆదాయం జోడించబడింది.";
            default -> "Added " + amt + " rupees income from " + source + ".";
        };
    }

    private String categoryCreatedMessage(String lang, String name) {
        return switch (lang) {
            case "hi" -> "नई कैटेगरी " + name + " बना दी गई है।";
            case "kn" -> "ಹೊಸ ವರ್ಗ " + name + " ರಚಿಸಲಾಗಿದೆ.";
            case "ta" -> "புதிய பிரிவு " + name + " உருவாக்கப்பட்டது.";
            case "te" -> "కొత్త వర్గం " + name + " సృష్టించబడింది.";
            default -> "Created new category " + name + ".";
        };
    }

    private String balanceSummaryMessage(String lang, BigDecimal income, BigDecimal spent, BigDecimal balance) {
        return switch (lang) {
            case "hi" -> "इस महीने आपकी कुल आय " + fmt(income) + " रुपये और खर्च " + fmt(spent) + " रुपये है। आपका शेष बैलेंस " + fmt(balance) + " रुपये है।";
            default -> "This month your total income is " + fmt(income) + " rupees, spent is " + fmt(spent) + " rupees, and remaining balance is " + fmt(balance) + " rupees.";
        };
    }

    private String navMessage(String lang, String path) {
        String page = path.replace("/", "");
        return switch (lang) {
            case "hi" -> page + " पेज खोल रही हूँ।";
            case "kn" -> page + " ಪುಟವನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ.";
            case "ta" -> page + " பக்கத்தைத் திறக்கிறேன்.";
            case "te" -> page + " పేజీని తెరుస్తున్నాను.";
            default -> "Opening " + page + " for you.";
        };
    }

    private String askAmountMessage(String lang, String type) {
        return switch (lang) {
            case "hi" -> "कृपया " + type + " के लिए सही राशि बताएं।";
            default -> "Please mention the amount for the " + type + ", for example: 500 rupees.";
        };
    }

    private String helpMessage(String lang) {
        return switch (lang) {
            case "hi" -> "मैं खर्च जोड़ सकती हूँ, बजट बढ़ा या घटा सकती हूँ, आय जोड़ सकती हूँ, या मासिक विश्लेषण बता सकती हूँ। बोलें जैसे: 250 रुपये खाने पर खर्च किए, या फूड बजट 1000 बढ़ाओ।";
            default -> "I can log expenses, adjust budgets, add income, or analyze your monthly spending. Try saying: Spent 250 on lunch via UPI, or Increase food budget by 1000.";
        };
    }
}
