import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { FriendsPage } from '@/features/friends/FriendsPage';
import { AddFriendPage } from '@/features/friends/AddFriendPage';
import { ChatPage } from '@/features/chat/ChatPage';
import { SavingsPage } from '@/features/savings/SavingsPage';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ExpensesPage } from '@/features/expenses/ExpensesPage';
import { IncomePage } from '@/features/income/IncomePage';
import { BudgetsPage } from '@/features/budgets/BudgetsPage';
import { CategoriesPage } from '@/features/categories/CategoriesPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { GroupsPage } from '@/features/groups/GroupsPage';
import { ParentModePage } from '@/features/parent/ParentModePage';
import { ImportPage } from '@/features/imports/ImportPage';
import { SimulatorPage } from '@/features/simulator/SimulatorPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { WrappedPage } from '@/features/wrapped/WrappedPage';
import { GamificationPage } from '@/features/gamification/GamificationPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/expenses" element={<ExpensesPage />} />
                  <Route path="/income" element={<IncomePage />} />
                  <Route path="/budgets" element={<BudgetsPage />} />
                  <Route path="/categories" element={<CategoriesPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/groups" element={<GroupsPage />} />
                  <Route path="/friends" element={<FriendsPage />} />
                  <Route path="/add-friend/:code" element={<AddFriendPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/savings" element={<SavingsPage />} />
                  <Route path="/parent" element={<ParentModePage />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/simulator" element={<SimulatorPage />} />
                  <Route path="/goals" element={<GoalsPage />} />
                  <Route path="/wrapped" element={<WrappedPage />} />
                  <Route path="/gamification" element={<GamificationPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
