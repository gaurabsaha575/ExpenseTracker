package com.spendwise.service.impl;

import com.spendwise.dto.analytics.*;
import com.spendwise.dto.analytics.DashboardResponse.CategoryBreakdownItem;
import com.spendwise.dto.analytics.DashboardResponse.SpendingTrendPoint;
import com.spendwise.dto.analytics.ReportsResponse;
import com.spendwise.dto.analytics.ReportsResponse.MonthlyComparisonPoint;
import com.spendwise.dto.analytics.ReportsResponse.PaymentMethodBreakdownItem;
import com.spendwise.dto.analytics.ReportsResponse.TrendPoint;
import com.spendwise.dto.budget.BudgetResponse;
import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.entity.Category;
import com.spendwise.entity.Expense;
import com.spendwise.entity.Income;
import com.spendwise.entity.User;
import com.spendwise.exception.ResourceNotFoundException;
import com.spendwise.mapper.ExpenseMapper;
import com.spendwise.repository.ExpenseRepository;
import com.spendwise.repository.IncomeRepository;
import com.spendwise.repository.UserRepository;
import com.spendwise.service.AnalyticsService;
import com.spendwise.service.BudgetService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
public class AnalyticsServiceImpl implements AnalyticsService {

    private static final DateTimeFormatter SHORT_DAY_FMT = DateTimeFormatter.ofPattern("MMM dd");
    private static final DateTimeFormatter MONTH_FMT = DateTimeFormatter.ofPattern("MMM yyyy");

    private final ExpenseRepository expenseRepository;
    private final IncomeRepository incomeRepository;
    private final UserRepository userRepository;
    private final BudgetService budgetService;
    private final ExpenseMapper expenseMapper;

    @Override
    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(Long userId, int month, int year) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        YearMonth ym = YearMonth.of(year, month);
        LocalDate start = ym.atDay(1);
        LocalDate end = ym.atEndOfMonth();

        YearMonth prevYm = ym.minusMonths(1);
        BigDecimal prevSpent = expenseRepository.sumAmountByUserIdAndDateRange(
                userId, prevYm.atDay(1), prevYm.atEndOfMonth());

        List<Expense> expenses = expenseRepository
                .findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(userId, start, end);
        BigDecimal totalSpent = expenses.stream()
                .map(Expense::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalIncome = incomeRepository.sumAmountByUserIdAndDateRange(userId, start, end);
        if (totalIncome.compareTo(BigDecimal.ZERO) == 0 && user.getMonthlyAllowance().compareTo(BigDecimal.ZERO) > 0) {
            totalIncome = user.getMonthlyAllowance();
        }

        BigDecimal remainingBalance = totalIncome.subtract(totalSpent);
        BigDecimal savings = remainingBalance.max(BigDecimal.ZERO);
        double savingsRate = totalIncome.compareTo(BigDecimal.ZERO) > 0
                ? savings.multiply(BigDecimal.valueOf(100))
                .divide(totalIncome, 1, RoundingMode.HALF_UP)
                .doubleValue()
                : 0.0;

        List<BudgetResponse> budgets = budgetService.getBudgetsForMonth(userId, month, year);
        BudgetResponse overallBudget = budgets.stream().filter(BudgetResponse::overall).findFirst().orElse(null);
        BigDecimal overallLimit = overallBudget != null
                ? overallBudget.amountLimit()
                : user.getOverallMonthlyBudget();

        double overallPercent = overallLimit.compareTo(BigDecimal.ZERO) > 0
                ? totalSpent.multiply(BigDecimal.valueOf(100))
                .divide(overallLimit, 1, RoundingMode.HALF_UP)
                .doubleValue()
                : 0.0;

        double spentChangePercent = prevSpent.compareTo(BigDecimal.ZERO) > 0
                ? totalSpent.subtract(prevSpent)
                .multiply(BigDecimal.valueOf(100))
                .divide(prevSpent, 1, RoundingMode.HALF_UP)
                .doubleValue()
                : 0.0;

        List<CategoryBreakdownItem> categoryBreakdown = buildCategoryBreakdown(expenses, totalSpent);
        CategoryBreakdownItem topCategory = categoryBreakdown.isEmpty() ? null : categoryBreakdown.get(0);

        List<SpendingTrendPoint> spendingTrend = buildDailySpendingTrend(ym, expenses);
        List<BudgetResponse> budgetAlerts = budgets.stream()
                .filter(b -> !"OK".equals(b.alertLevel()))
                .toList();

        List<ExpenseResponse> recentTransactions = expenses.stream()
                .limit(5)
                .map(expenseMapper::toResponse)
                .toList();

        return new DashboardResponse(
                month,
                year,
                totalSpent,
                totalIncome,
                remainingBalance,
                savings,
                savingsRate,
                overallLimit,
                overallPercent,
                spentChangePercent,
                topCategory,
                spendingTrend,
                categoryBreakdown,
                budgetAlerts,
                recentTransactions
        );
    }

    @Override
    @Transactional(readOnly = true)
    public ReportsResponse getReports(Long userId, int months) {
        LocalDate today = LocalDate.now();
        int safeMonths = Math.max(1, Math.min(months, 12));

        // Daily trend (last 30 days)
        LocalDate thirtyDaysAgo = today.minusDays(29);
        List<Expense> dailyExpenses = expenseRepository
                .findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(userId, thirtyDaysAgo, today);
        List<Income> dailyIncomes = incomeRepository
                .findByUserIdAndIncomeDateBetweenOrderByIncomeDateDesc(userId, thirtyDaysAgo, today);

        Map<LocalDate, BigDecimal> expByDay = new HashMap<>();
        for (Expense e : dailyExpenses) {
            expByDay.merge(e.getExpenseDate(), e.getAmount(), BigDecimal::add);
        }
        Map<LocalDate, BigDecimal> incByDay = new HashMap<>();
        for (Income i : dailyIncomes) {
            incByDay.merge(i.getIncomeDate(), i.getAmount(), BigDecimal::add);
        }

        List<TrendPoint> dailyTrend = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            LocalDate d = thirtyDaysAgo.plusDays(i);
            dailyTrend.add(new TrendPoint(
                    d.format(SHORT_DAY_FMT),
                    expByDay.getOrDefault(d, BigDecimal.ZERO),
                    incByDay.getOrDefault(d, BigDecimal.ZERO)
            ));
        }

        // Weekly trend (last 8 weeks)
        List<TrendPoint> weeklyTrend = new ArrayList<>();
        for (int w = 7; w >= 0; w--) {
            LocalDate wEnd = today.minusWeeks(w);
            LocalDate wStart = wEnd.minusDays(6);
            BigDecimal wExp = expenseRepository.sumAmountByUserIdAndDateRange(userId, wStart, wEnd);
            BigDecimal wInc = incomeRepository.sumAmountByUserIdAndDateRange(userId, wStart, wEnd);
            weeklyTrend.add(new TrendPoint(wStart.format(SHORT_DAY_FMT), wExp, wInc));
        }

        // Monthly comparison
        List<MonthlyComparisonPoint> monthlyComparison = new ArrayList<>();
        YearMonth currentYm = YearMonth.from(today);
        for (int m = safeMonths - 1; m >= 0; m--) {
            YearMonth ym = currentYm.minusMonths(m);
            LocalDate mStart = ym.atDay(1);
            LocalDate mEnd = ym.atEndOfMonth();
            BigDecimal mInc = incomeRepository.sumAmountByUserIdAndDateRange(userId, mStart, mEnd);
            BigDecimal mExp = expenseRepository.sumAmountByUserIdAndDateRange(userId, mStart, mEnd);
            monthlyComparison.add(new MonthlyComparisonPoint(
                    ym.format(MONTH_FMT),
                    mInc,
                    mExp,
                    mInc.subtract(mExp).max(BigDecimal.ZERO)
            ));
        }

        // Category & payment method breakdown for current period (last N months)
        LocalDate periodStart = currentYm.minusMonths(safeMonths - 1).atDay(1);
        List<Expense> periodExpenses = expenseRepository
                .findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(userId, periodStart, today);
        BigDecimal periodTotal = periodExpenses.stream()
                .map(Expense::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<CategoryBreakdownItem> categoryBreakdown = buildCategoryBreakdown(periodExpenses, periodTotal);
        List<PaymentMethodBreakdownItem> paymentMethodBreakdown = buildPaymentMethodBreakdown(periodExpenses, periodTotal);

        return new ReportsResponse(
                dailyTrend,
                weeklyTrend,
                monthlyComparison,
                categoryBreakdown,
                paymentMethodBreakdown
        );
    }

    private List<CategoryBreakdownItem> buildCategoryBreakdown(List<Expense> expenses, BigDecimal total) {
        Map<Long, BigDecimal> sums = new HashMap<>();
        Map<Long, Category> cats = new HashMap<>();
        for (Expense e : expenses) {
            Category c = e.getCategory();
            cats.putIfAbsent(c.getId(), c);
            sums.merge(c.getId(), e.getAmount(), BigDecimal::add);
        }

        return sums.entrySet().stream()
                .sorted(Map.Entry.<Long, BigDecimal>comparingByValue().reversed())
                .map(entry -> {
                    Category c = cats.get(entry.getKey());
                    double pct = total.compareTo(BigDecimal.ZERO) > 0
                            ? entry.getValue().multiply(BigDecimal.valueOf(100))
                            .divide(total, 1, RoundingMode.HALF_UP)
                            .doubleValue()
                            : 0.0;
                    return new CategoryBreakdownItem(
                            c.getId(),
                            c.getName(),
                            c.getColor(),
                            c.getIcon(),
                            entry.getValue(),
                            pct
                    );
                })
                .toList();
    }

    private List<PaymentMethodBreakdownItem> buildPaymentMethodBreakdown(List<Expense> expenses, BigDecimal total) {
        Map<String, BigDecimal> sums = new HashMap<>();
        Map<String, Long> counts = new HashMap<>();
        for (Expense e : expenses) {
            String method = e.getPaymentMethod().name();
            sums.merge(method, e.getAmount(), BigDecimal::add);
            counts.merge(method, 1L, Long::sum);
        }

        return sums.entrySet().stream()
                .sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed())
                .map(entry -> {
                    double pct = total.compareTo(BigDecimal.ZERO) > 0
                            ? entry.getValue().multiply(BigDecimal.valueOf(100))
                            .divide(total, 1, RoundingMode.HALF_UP)
                            .doubleValue()
                            : 0.0;
                    return new PaymentMethodBreakdownItem(
                            entry.getKey(),
                            entry.getValue(),
                            counts.getOrDefault(entry.getKey(), 0L),
                            pct
                    );
                })
                .toList();
    }

    private List<SpendingTrendPoint> buildDailySpendingTrend(YearMonth ym, List<Expense> expenses) {
        Map<LocalDate, BigDecimal> byDay = new HashMap<>();
        for (Expense e : expenses) {
            byDay.merge(e.getExpenseDate(), e.getAmount(), BigDecimal::add);
        }

        List<SpendingTrendPoint> points = new ArrayList<>();
        int days = ym.lengthOfMonth();
        for (int day = 1; day <= days; day++) {
            LocalDate date = ym.atDay(day);
            points.add(new SpendingTrendPoint(
                    String.valueOf(day),
                    byDay.getOrDefault(date, BigDecimal.ZERO)
            ));
        }
        return points;
    }

    @Override
    @Transactional(readOnly = true)
    public SafeToSpendResponse getSafeToSpend(Long userId) {
        LocalDate today = LocalDate.now();
        DashboardResponse dash = getDashboard(userId, today.getMonthValue(), today.getYear());

        LocalDate endOfMonth = YearMonth.from(today).atEndOfMonth();
        int daysUntilNextAllowance = Math.max(1, (int) (endOfMonth.toEpochDay() - today.toEpochDay() + 1));

        List<Expense> recurring = expenseRepository.findByUserIdAndRecurringTrueOrderByNextDueDateAsc(userId);
        BigDecimal upcomingBills = recurring.stream()
                .filter(e -> e.getNextDueDate() != null
                        && !e.getNextDueDate().isBefore(today)
                        && !e.getNextDueDate().isAfter(endOfMonth))
                .map(Expense::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal remainingBalance = dash.remainingBalance() != null ? dash.remainingBalance() : BigDecimal.ZERO;
        BigDecimal spendable = remainingBalance.subtract(upcomingBills).max(BigDecimal.ZERO);
        BigDecimal dailyLimit = spendable.divide(BigDecimal.valueOf(daysUntilNextAllowance), 2, RoundingMode.HALF_UP);

        BigDecimal spentToday = expenseRepository.sumAmountByUserIdAndDateRange(userId, today, today);
        BigDecimal remainingToday = dailyLimit.subtract(spentToday);

        String status;
        if (dailyLimit.compareTo(BigDecimal.ZERO) <= 0 || remainingToday.compareTo(BigDecimal.ZERO) < 0) {
            status = "RED";
        } else if (spentToday.compareTo(dailyLimit.multiply(BigDecimal.valueOf(0.75))) >= 0) {
            status = "AMBER";
        } else {
            status = "GREEN";
        }

        return new SafeToSpendResponse(
                dailyLimit,
                remainingBalance,
                upcomingBills,
                spentToday,
                remainingToday,
                daysUntilNextAllowance,
                status
        );
    }

    @Override
    @Transactional(readOnly = true)
    public RunwayForecastResponse getRunwayForecast(Long userId) {
        LocalDate today = LocalDate.now();
        DashboardResponse dash = getDashboard(userId, today.getMonthValue(), today.getYear());
        BigDecimal currentBalance = dash.remainingBalance() != null ? dash.remainingBalance() : BigDecimal.ZERO;

        LocalDate start = today.minusDays(44);
        List<Expense> history = expenseRepository.findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(userId, start, today);
        Map<LocalDate, BigDecimal> dailyMap = new HashMap<>();
        for (Expense e : history) {
            dailyMap.merge(e.getExpenseDate(), e.getAmount(), BigDecimal::add);
        }

        List<Double> dailySeries = new ArrayList<>();
        for (int i = 44; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            dailySeries.add(dailyMap.getOrDefault(d, BigDecimal.ZERO).doubleValue());
        }

        double avgBurnDouble = computeForecastDailyBurn(dailySeries);
        BigDecimal avgDailySpend = BigDecimal.valueOf(avgBurnDouble).setScale(2, RoundingMode.HALF_UP);

        int daysLeftInMonth = Math.max(1, (int) (YearMonth.from(today).atEndOfMonth().toEpochDay() - today.toEpochDay() + 1));
        int daysOfRunway;
        if (currentBalance.compareTo(BigDecimal.ZERO) <= 0) {
            daysOfRunway = 0;
        } else if (avgBurnDouble <= 0.01) {
            daysOfRunway = 365;
        } else {
            daysOfRunway = (int) Math.floor(currentBalance.doubleValue() / avgBurnDouble);
        }

        LocalDate predictedZeroDate = today.plusDays(daysOfRunway);
        boolean alertTriggered = daysOfRunway < daysLeftInMonth;

        List<RunwayForecastResponse.ForecastPoint> forecastPoints = new ArrayList<>();
        int horizon = Math.min(30, Math.max(daysLeftInMonth, 14));
        for (int d = 0; d <= horizon; d++) {
            LocalDate ptDate = today.plusDays(d);
            BigDecimal projected = currentBalance
                    .subtract(avgDailySpend.multiply(BigDecimal.valueOf(d)))
                    .max(BigDecimal.ZERO);
            forecastPoints.add(new RunwayForecastResponse.ForecastPoint(ptDate.format(SHORT_DAY_FMT), projected));
        }

        return new RunwayForecastResponse(
                predictedZeroDate,
                daysOfRunway,
                daysLeftInMonth,
                alertTriggered,
                avgDailySpend,
                currentBalance,
                forecastPoints
        );
    }

    /**
     * Combines weighted moving average (recent days weighted higher) with linear regression slope.
     */
    public static double computeForecastDailyBurn(List<Double> dailySpends) {
        if (dailySpends == null || dailySpends.isEmpty()) return 0.0;
        int n = dailySpends.size();
        double weightedSum = 0.0;
        double weightTotal = 0.0;
        double sumX = 0.0, sumY = 0.0, sumXY = 0.0, sumX2 = 0.0;

        for (int i = 0; i < n; i++) {
            double y = Math.max(0.0, dailySpends.get(i));
            double w = (i + 1);
            weightedSum += y * w;
            weightTotal += w;

            sumX += i;
            sumY += y;
            sumXY += i * y;
            sumX2 += (double) i * i;
        }

        double wma = weightTotal > 0 ? weightedSum / weightTotal : 0.0;
        double denom = n * sumX2 - sumX * sumX;
        double regNext = wma;
        if (denom != 0) {
            double slope = (n * sumXY - sumX * sumY) / denom;
            double intercept = (sumY - slope * sumX) / n;
            regNext = Math.max(0.0, intercept + slope * n);
        }
        return Math.max(0.0, (wma * 0.7) + (regNext * 0.3));
    }

    @Override
    @Transactional(readOnly = true)
    public FinancialHealthResponse getHealthScore(Long userId) {
        LocalDate today = LocalDate.now();
        DashboardResponse dash = getDashboard(userId, today.getMonthValue(), today.getYear());
        List<BudgetResponse> budgets = budgetService.getBudgetsForMonth(userId, today.getMonthValue(), today.getYear());

        int savingsScore = (int) Math.min(30, Math.round(Math.max(0, dash.savingsRate()) * 0.75));
        long exceededCount = budgets.stream().filter(b -> "EXCEEDED_100".equals(b.alertLevel())).count();
        long warnCount = budgets.stream().filter(b -> "WARNING_80".equals(b.alertLevel())).count();
        int budgetAdherenceScore = (int) Math.max(0, 30 - exceededCount * 10 - warnCount * 4);

        List<Expense> monthExpenses = expenseRepository.findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(
                userId, YearMonth.from(today).atDay(1), today);
        int activeDays = (int) monthExpenses.stream().map(Expense::getExpenseDate).distinct().count();
        int noSpendDays = Math.max(0, today.getDayOfMonth() - activeDays);
        int consistencyScore = Math.min(20, 8 + noSpendDays);

        BigDecimal income = dash.totalIncome() != null ? dash.totalIncome() : BigDecimal.ZERO;
        BigDecimal balance = dash.remainingBalance() != null ? dash.remainingBalance() : BigDecimal.ZERO;
        int emergencyBufferScore = income.compareTo(BigDecimal.ZERO) > 0
                ? (int) Math.min(20, Math.max(0, balance.multiply(BigDecimal.valueOf(20)).divide(income, 0, RoundingMode.HALF_UP).intValue()))
                : 10;

        int score = Math.min(100, Math.max(0, savingsScore + budgetAdherenceScore + consistencyScore + emergencyBufferScore));
        String grade = score >= 80 ? "Excellent" : score >= 60 ? "Good" : score >= 40 ? "Fair" : "Needs Attention";

        List<String> tips = new ArrayList<>();
        if (dash.savingsRate() < 20) {
            tips.add("Aim to save at least 20% of your monthly allowance by trimming non-essential spends.");
        } else {
            tips.add("Great savings rate! Consider moving your surplus into a dedicated Savings Goal.");
        }
        if (exceededCount > 0) {
            tips.add("You have " + exceededCount + " exceeded budget(s). Review category limits or pause discretionary purchases.");
        } else {
            tips.add("All category budgets are under control—keep checking your Safe-to-Spend limit daily.");
        }
        if (dash.topCategory() != null) {
            tips.add("Your top spending category is " + dash.topCategory().categoryName() + ". Try setting a weekly cap on it in the What-If Simulator.");
        }

        return new FinancialHealthResponse(score, grade, savingsScore, budgetAdherenceScore, consistencyScore, emergencyBufferScore, tips);
    }

    @Override
    @Transactional(readOnly = true)
    public WrappedResponse getWrapped(Long userId, int month, int year) {
        YearMonth ym = YearMonth.of(year, month);
        DashboardResponse dash = getDashboard(userId, month, year);
        List<Expense> expenses = expenseRepository.findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(
                userId, ym.atDay(1), ym.atEndOfMonth());

        Expense biggest = expenses.stream().max(Comparator.comparing(Expense::getAmount)).orElse(null);
        int activeDays = (int) expenses.stream().map(Expense::getExpenseDate).distinct().count();
        int daysElapsed = ym.equals(YearMonth.now()) ? LocalDate.now().getDayOfMonth() : ym.lengthOfMonth();
        int noSpendDays = Math.max(0, daysElapsed - activeDays);

        Map<String, Long> methodCounts = new HashMap<>();
        for (Expense e : expenses) {
            methodCounts.merge(e.getPaymentMethod().name(), 1L, Long::sum);
        }
        String topMethod = methodCounts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse("UPI");

        return new WrappedResponse(
                ym.format(MONTH_FMT),
                dash.totalSpent(),
                dash.totalIncome(),
                dash.savings(),
                dash.savingsRate(),
                dash.topCategory() != null ? dash.topCategory().categoryName() : "None",
                dash.topCategory() != null ? dash.topCategory().amount() : BigDecimal.ZERO,
                biggest != null ? biggest.getTitle() : "None",
                biggest != null ? biggest.getAmount() : BigDecimal.ZERO,
                noSpendDays,
                expenses.size(),
                topMethod
        );
    }

    @Override
    @Transactional(readOnly = true)
    public GamificationResponse getGamification(Long userId) {
        LocalDate today = LocalDate.now();
        YearMonth ym = YearMonth.from(today);
        DashboardResponse dash = getDashboard(userId, ym.getMonthValue(), ym.getYear());

        List<Expense> recent = expenseRepository.findByUserIdAndExpenseDateBetweenOrderByExpenseDateDesc(
                userId, ym.atDay(1), today);
        Set<LocalDate> spendDates = new HashSet<>();
        for (Expense e : recent) {
            spendDates.add(e.getExpenseDate());
        }

        int noSpendDays = 0;
        int currentStreak = 0;
        boolean streakBroken = false;
        for (int d = today.getDayOfMonth(); d >= 1; d--) {
            LocalDate date = ym.atDay(d);
            if (!spendDates.contains(date)) {
                noSpendDays++;
                if (!streakBroken) currentStreak++;
            } else {
                streakBroken = true;
            }
        }

        BigDecimal income = dash.totalIncome() != null ? dash.totalIncome() : BigDecimal.ZERO;
        BigDecimal target = income.multiply(BigDecimal.valueOf(0.20)).setScale(0, RoundingMode.HALF_UP);
        if (target.compareTo(BigDecimal.ZERO) <= 0) target = BigDecimal.valueOf(1000);
        BigDecimal saved = dash.savings() != null ? dash.savings() : BigDecimal.ZERO;
        double progress = Math.min(100.0, saved.multiply(BigDecimal.valueOf(100)).divide(target, 1, RoundingMode.HALF_UP).doubleValue());

        List<GamificationResponse.BadgeItem> badges = List.of(
                new GamificationResponse.BadgeItem("first-log", "Tracker Pro", "Logged 5+ expenses this month", recent.size() >= 5),
                new GamificationResponse.BadgeItem("no-spend-3", "Mindful Spender", "Achieved 3+ no-spend days this month", noSpendDays >= 3),
                new GamificationResponse.BadgeItem("saver-20", "20% Club", "Saved 20% or more of your monthly income", dash.savingsRate() >= 20.0),
                new GamificationResponse.BadgeItem("budget-keeper", "Budget Guardian", "Zero exceeded budgets this month", dash.budgetAlerts().stream().noneMatch(b -> "EXCEEDED_100".equals(b.alertLevel())))
        );

        return new GamificationResponse(
                currentStreak,
                noSpendDays,
                recent.size(),
                saved,
                target,
                progress,
                badges
        );
    }
}
