export type Role = 'USER' | 'ADMIN';

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';

export type RecurringFrequency = 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface User {
  id: number;
  fullName: string;
  email: string;
  userCode?: string;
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
  openingGreetingText: string;
  lang: AssistantLang;
  todaySpent: number;
  todayCount: number;
  currentMonthSpent: number;
  previousMonthSpent: number;
  spentChangePercent: number;
  overallBudgetLimit: number;
  remainingBudget: number;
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

export interface SafeToSpendData {
  dailyLimit: number;
  remainingBalance: number;
  upcomingRecurringBills: number;
  spentToday: number;
  remainingToday: number;
  daysUntilNextAllowance: number;
  status: 'GREEN' | 'AMBER' | 'RED';
}

export interface RunwayForecastData {
  predictedZeroDate: string;
  daysOfRunway: number;
  daysLeftInMonth: number;
  alertTriggered: boolean;
  avgDailySpend: number;
  currentBalance: number;
  forecastPoints: { label: string; projectedBalance: number }[];
}

export interface SmartExpenseParseResult {
  amount: number | null;
  title: string;
  categoryId: number | null;
  categoryName: string;
  paymentMethod: PaymentMethod;
  expenseDate: string;
  confidence: number;
  parserSource: string;
}

export interface FinancialHealthData {
  score: number;
  grade: string;
  savingsScore: number;
  budgetAdherenceScore: number;
  consistencyScore: number;
  emergencyBufferScore: number;
  tips: string[];
}

export interface WrappedData {
  monthLabel: string;
  totalSpent: number;
  totalIncome: number;
  totalSaved: number;
  savingsRate: number;
  topCategoryName: string;
  topCategoryAmount: number;
  biggestExpenseTitle: string;
  biggestExpenseAmount: number;
  noSpendDays: number;
  totalTransactions: number;
  topPaymentMethod: string;
}

export interface GamificationData {
  currentStreakDays: number;
  noSpendDaysThisMonth: number;
  totalTransactionsThisMonth: number;
  savedThisMonth: number;
  monthlyChallengeTarget: number;
  challengeProgressPercent: number;
  badges: { id: string; name: string; description: string; unlocked: boolean }[];
}

export interface SplitGroupSummary {
  id: number;
  name: string;
  description?: string;
  memberCount: number;
  totalSpent: number;
  owner: boolean;
}

export interface GroupMember {
  id: number;
  name: string;
  upiId?: string | null;
  netBalance: number;
  userCode?: string | null;
  linked: boolean;
  you: boolean;
}

export interface GroupDebt {
  fromMemberId: number;
  fromName: string;
  toMemberId: number;
  toName: string;
  toUpiId?: string | null;
  amount: number;
  upiDeepLink?: string | null;
}

export interface GroupActivity {
  type: 'EXPENSE' | 'SETTLEMENT';
  description: string;
  amount: number;
  timestamp: string;
  yourShare?: number | null;
  paidByYou: boolean;
}

export interface SplitGroupDetail {
  id: number;
  name: string;
  description?: string;
  members: GroupMember[];
  simplifiedDebts: GroupDebt[];
  activityFeed: GroupActivity[];
  currentMemberId: number | null;
  owner: boolean;
  ownerName: string;
  youOwe: number;
  youAreOwed: number;
}

export interface ParentOverviewData {
  role: string;
  inviteCode?: string;
  linkedParents: { id: number; fullName: string; email: string }[];
  linkedStudents: {
    studentId: number;
    studentName: string;
    currency: string;
    monthlyAllowance: number;
    totalSpent: number;
    remainingBalance: number;
    categoryBreakdown: CategoryBreakdownItem[];
  }[];
  requests: {
    id: number;
    studentId: number;
    studentName: string;
    parentName: string;
    amount: number;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'DECLINED';
    parentNote?: string;
    createdAt: string;
  }[];
  notifications: { id: number; title: string; message: string; read: boolean; createdAt: string }[];
}

export interface ParsedImportRow {
  tempId: string;
  title: string;
  amount: number;
  expenseDate: string;
  categoryId: number;
  categoryName: string;
  paymentMethod: PaymentMethod;
  duplicate: boolean;
}

export interface SavingsGoalData {
  id: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  color: string;
  progressPercent: number;
  monthsRemaining: number;
  requiredMonthlyContribution: number;
}

export interface FriendEntry {
  friendshipId: number;
  userId: number;
  fullName: string;
  userCode: string;
  since: string;
}

export interface FriendRequestEntry {
  id: number;
  userId: number;
  fullName: string;
  userCode: string;
  createdAt: string;
}

export interface FriendsOverview {
  friends: FriendEntry[];
  incoming: FriendRequestEntry[];
  outgoing: FriendRequestEntry[];
}

export interface FriendProfilePreview {
  fullName: string;
  userCode: string;
  relation: 'SELF' | 'FRIENDS' | 'REQUEST_SENT' | 'REQUEST_RECEIVED' | 'NONE';
  requestId: number | null;
}

export interface ChatConversation {
  groupId: number;
  name: string;
  memberCount: number;
  lastMessageId: number | null;
  lastMessage: string | null;
  lastSender: string | null;
  lastAt: string | null;
}

export interface ChatMessage {
  id: number;
  senderId: number;
  senderName: string;
  content: string;
  clientId: string | null;
  createdAt: string;
  mine: boolean;
}

export type SavingsAccountType = 'BANK' | 'CASH' | 'WALLET' | 'UPI' | 'FD' | 'OTHER';

export interface SavingsAccount {
  id: number;
  name: string;
  accountType: SavingsAccountType;
  balance: number;
  notes?: string | null;
}

export interface SavingsTransaction {
  id: number;
  accountId: number;
  accountName: string;
  accountType: SavingsAccountType;
  type: 'DEPOSIT' | 'WITHDRAWAL';
  amount: number;
  title: string;
  place?: string | null;
  date: string;
  linkedExpense: boolean;
}

export interface SavingsSummary {
  totalSavings: number;
  spentThisMonth: number;
  accounts: SavingsAccount[];
}
