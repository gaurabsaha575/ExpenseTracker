import { apiClient } from './client';
import type {
  AssistantBriefing,
  AssistantCommandResult,
  AssistantLang,
  AuthResponse,
  Budget,
  Category,
  DashboardData,
  Expense,
  FinancialHealthData,
  GamificationData,
  Income,
  PageResponse,
  ParentOverviewData,
  ParsedImportRow,
  PaymentMethod,
  RecurringFrequency,
  ReportsData,
  RunwayForecastData,
  SafeToSpendData,
  SavingsGoalData,
  SmartExpenseParseResult,
  SplitGroupDetail,
  SplitGroupSummary,
  User,
  WrappedData,
} from '@/types';

export interface ExpenseFilters {
  search?: string;
  categoryId?: number;
  paymentMethod?: PaymentMethod | '';
  startDate?: string;
  endDate?: string;
  minAmount?: number;
  maxAmount?: number;
  recurring?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

export interface ExpensePayload {
  categoryId: number;
  title: string;
  amount: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  receiptTag?: string;
  recurring: boolean;
  recurringFrequency?: RecurringFrequency;
  nextDueDate?: string;
}

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    apiClient.post<AuthResponse>('/auth/login', payload).then((r) => r.data),
  register: (payload: { fullName: string; email: string; password: string; currency?: string }) =>
    apiClient.post<AuthResponse>('/auth/register', payload).then((r) => r.data),
  logout: (refreshToken: string) =>
    apiClient.post('/auth/logout', { refreshToken }).then((r) => r.data),
  forgotPassword: (email: string) =>
    apiClient
      .post<{ message: string; mockResetToken?: string }>('/auth/forgot-password', { email })
      .then((r) => r.data),
  resetPassword: (payload: { token: string; newPassword: string }) =>
    apiClient.post<{ message: string }>('/auth/reset-password', payload).then((r) => r.data),
};

export const userApi = {
  getMe: () => apiClient.get<User>('/users/me').then((r) => r.data),
  updateProfile: (payload: {
    fullName: string;
    currency: string;
    themePreference: string;
    monthlyAllowance?: number;
    overallMonthlyBudget?: number;
  }) => apiClient.put<User>('/users/me', payload).then((r) => r.data),
  completeOnboarding: (payload: {
    monthlyAllowance: number;
    overallMonthlyBudget: number;
    currency: string;
  }) => apiClient.post<User>('/users/me/onboarding', payload).then((r) => r.data),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiClient.put<{ message: string }>('/users/me/password', payload).then((r) => r.data),
};

export const categoryApi = {
  getAll: () => apiClient.get<Category[]>('/categories').then((r) => r.data),
  create: (payload: { name: string; color: string; icon: string }) =>
    apiClient.post<Category>('/categories', payload).then((r) => r.data),
  update: (id: number, payload: { name: string; color: string; icon: string }) =>
    apiClient.put<Category>(`/categories/${id}`, payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/categories/${id}`),
};

export const expenseApi = {
  list: (filters: ExpenseFilters = {}) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    );
    return apiClient.get<PageResponse<Expense>>('/expenses', { params }).then((r) => r.data);
  },
  getRecurring: () => apiClient.get<Expense[]>('/expenses/recurring').then((r) => r.data),
  create: (payload: ExpensePayload) =>
    apiClient.post<Expense>('/expenses', payload).then((r) => r.data),
  update: (id: number, payload: ExpensePayload) =>
    apiClient.put<Expense>(`/expenses/${id}`, payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/expenses/${id}`),
  exportCsv: (filters: ExpenseFilters = {}) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    );
    return apiClient.get('/expenses/export/csv', { params, responseType: 'blob' }).then((r) => r.data);
  },
  exportPdf: (filters: ExpenseFilters = {}) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== undefined && v !== '' && v !== null)
    );
    return apiClient.get('/expenses/export/pdf', { params, responseType: 'blob' }).then((r) => r.data);
  },
  parse: (text: string) =>
    apiClient.post<SmartExpenseParseResult>('/expenses/parse', { text }).then((r) => r.data),
};

export const incomeApi = {
  list: (page = 0, size = 15) =>
    apiClient.get<PageResponse<Income>>('/incomes', { params: { page, size } }).then((r) => r.data),
  create: (payload: {
    source: string;
    amount: number;
    incomeDate: string;
    recurring: boolean;
    notes?: string;
  }) => apiClient.post<Income>('/incomes', payload).then((r) => r.data),
  update: (
    id: number,
    payload: { source: string; amount: number; incomeDate: string; recurring: boolean; notes?: string }
  ) => apiClient.put<Income>(`/incomes/${id}`, payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/incomes/${id}`),
};

export const budgetApi = {
  list: (month: number, year: number) =>
    apiClient.get<Budget[]>('/budgets', { params: { month, year } }).then((r) => r.data),
  upsert: (payload: {
    categoryId: number | null;
    budgetMonth: number;
    budgetYear: number;
    amountLimit: number;
  }) => apiClient.post<Budget>('/budgets', payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/budgets/${id}`),
};

export const analyticsApi = {
  dashboard: (month: number, year: number) =>
    apiClient.get<DashboardData>('/analytics/dashboard', { params: { month, year } }).then((r) => r.data),
  reports: (months = 6) =>
    apiClient.get<ReportsData>('/analytics/reports', { params: { months } }).then((r) => r.data),
  safeToSpend: () =>
    apiClient.get<SafeToSpendData>('/analytics/safe-to-spend').then((r) => r.data),
  runway: () =>
    apiClient.get<RunwayForecastData>('/analytics/runway').then((r) => r.data),
  healthScore: () =>
    apiClient.get<FinancialHealthData>('/analytics/health-score').then((r) => r.data),
  wrapped: (month: number, year: number) =>
    apiClient.get<WrappedData>('/analytics/wrapped', { params: { month, year } }).then((r) => r.data),
  gamification: () =>
    apiClient.get<GamificationData>('/analytics/gamification').then((r) => r.data),
};

export const groupsApi = {
  list: () => apiClient.get<SplitGroupSummary[]>('/groups').then((r) => r.data),
  lookup: (code: string) =>
    apiClient
      .get<{ fullName: string; userCode: string }>('/groups/lookup', { params: { code } })
      .then((r) => r.data),
  create: (payload: { name: string; description?: string; members: { name?: string; upiId?: string; userCode?: string }[] }) =>
    apiClient.post<SplitGroupSummary>('/groups', payload).then((r) => r.data),
  detail: (groupId: number) => apiClient.get<SplitGroupDetail>(`/groups/${groupId}`).then((r) => r.data),
  addMember: (groupId: number, payload: { name?: string; upiId?: string; userCode?: string }) =>
    apiClient.post(`/groups/${groupId}/members`, payload).then((r) => r.data),
  addExpense: (
    groupId: number,
    payload: {
      paidByMemberId: number;
      title: string;
      amount: number;
      splitType: 'EQUAL' | 'PERCENTAGE' | 'EXACT' | 'SHARES';
      expenseDate: string;
      shares?: { memberId: number; value: number }[];
      participantIds?: number[];
    }
  ) => apiClient.post(`/groups/${groupId}/expenses`, payload),
  settle: (groupId: number, payload: { fromMemberId: number; toMemberId: number; amount: number }) =>
    apiClient.post(`/groups/${groupId}/settle`, payload),
};

export const parentApi = {
  overview: () => apiClient.get<ParentOverviewData>('/parent/overview').then((r) => r.data),
  generateInviteCode: () =>
    apiClient.post<{ inviteCode: string }>('/parent/invite-code').then((r) => r.data),
  linkStudent: (inviteCode: string) => apiClient.post('/parent/link', { inviteCode }),
  requestExtraMoney: (payload: { amount: number; reason: string }) =>
    apiClient.post('/parent/extra-request', payload),
  decideRequest: (requestId: number, payload: { approved: boolean; note?: string }) =>
    apiClient.post(`/parent/requests/${requestId}/decision`, payload),
  updateAllowance: (studentId: number, monthlyAllowance: number) =>
    apiClient.put(`/parent/students/${studentId}/allowance`, { monthlyAllowance }),
  markAllRead: () => apiClient.post('/parent/notifications/read-all'),
};

export const importsApi = {
  parse: (payload: { rawText: string; mode: 'CSV' | 'SMS' }) =>
    apiClient.post<ParsedImportRow[]>('/imports/parse', payload).then((r) => r.data),
  confirm: (items: ExpensePayload[]) => apiClient.post('/imports/confirm', { items }).then((r) => r.data),
};

export const goalsApi = {
  list: () => apiClient.get<SavingsGoalData[]>('/goals').then((r) => r.data),
  create: (payload: {
    name: string;
    targetAmount: number;
    currentAmount?: number;
    targetDate: string;
    color?: string;
  }) => apiClient.post<SavingsGoalData>('/goals', payload).then((r) => r.data),
  contribute: (goalId: number, amount: number) =>
    apiClient.post<SavingsGoalData>(`/goals/${goalId}/contribute`, { amount }).then((r) => r.data),
  remove: (goalId: number) => apiClient.delete(`/goals/${goalId}`),
};

export const assistantApi = {
  briefing: (lang: AssistantLang) =>
    apiClient.get<AssistantBriefing>('/assistant/briefing', { params: { lang } }).then((r) => r.data),
  command: (payload: { text: string; lang: AssistantLang }) =>
    apiClient.post<AssistantCommandResult>('/assistant/command', payload).then((r) => r.data),
};
