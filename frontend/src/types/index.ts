export type Role = 'USER' | 'ADMIN';

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';

export type RecurringFrequency = 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  currency: string;
  themePreference: string;
  monthlyAllowance: number;
  overallMonthlyBudget: number;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresInMs: number;
  user: User;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
  defaultCategory: boolean;
}

export interface Expense {
  id: number;
  title: string;
  amount: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  receiptTag?: string;
  recurring: boolean;
  recurringFrequency?: RecurringFrequency;
  nextDueDate?: string;
  category: Category;
  createdAt: string;
}

export interface Income {
  id: number;
  source: string;
  amount: number;
  incomeDate: string;
  recurring: boolean;
  notes?: string;
  createdAt: string;
}

export interface Budget {
  id: number;
  category: Category | null;
  overall: boolean;
  budgetMonth: number;
  budgetYear: number;
  amountLimit: number;
  spentAmount: number;
  remainingAmount: number;
  percentageUsed: number;
  alertLevel: 'OK' | 'WARNING_80' | 'EXCEEDED_100';
}

export interface CategoryBreakdownItem {
  categoryId: number;
  categoryName: string;
  color: string;
  icon: string;
  amount: number;
  percentage: number;
}

export interface DashboardData {
  month: number;
  year: number;
  totalSpent: number;
  totalIncome: number;
  remainingBalance: number;
  savings: number;
  savingsRate: number;
  overallBudgetLimit: number;
  overallBudgetUsedPercent: number;
  spentChangePercent: number;
  topCategory: CategoryBreakdownItem | null;
  spendingTrend: { label: string; amount: number }[];
  categoryBreakdown: CategoryBreakdownItem[];
  budgetAlerts: Budget[];
  recentTransactions: Expense[];
}

export interface ReportsData {
  dailyTrend: { label: string; expense: number; income: number }[];
  weeklyTrend: { label: string; expense: number; income: number }[];
  monthlyComparison: {
    monthLabel: string;
    income: number;
    expense: number;
    savings: number;
  }[];
  categoryBreakdown: CategoryBreakdownItem[];
  paymentMethodBreakdown: {
    paymentMethod: string;
    amount: number;
    count: number;
    percentage: number;
  }[];
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export type AssistantLang = 'en' | 'hi' | 'kn' | 'ta' | 'te';

export interface AssistantBriefing {
  spokenText: string;
  displayText: string;
  lang: AssistantLang;
  currentMonthSpent: number;
  previousMonthSpent: number;
  spentChangePercent: number;
  overallBudgetLimit: number;
  overallBudgetUsedPercent: number;
  anyBudgetExceeded: boolean;
  exceededCategories: string[];
  warningCategories: string[];
}

export interface AssistantCommandResult {
  replyText: string;
  spokenText: string;
  lang: AssistantLang;
  actionExecuted: boolean;
  actionType: string;
  navigateTo: string | null;
  budgetExceededAlert: boolean;
  data: unknown;
}
