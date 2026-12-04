package com.spendwise.service.impl;

import com.spendwise.dto.analytics.DashboardResponse;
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
}
