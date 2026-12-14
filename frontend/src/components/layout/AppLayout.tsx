import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PiggyBank,
  Receipt,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Tag,
  Target,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { budgetApi } from '@/api/endpoints';
import { cn, getInitials } from '@/lib/utils';
import { OnboardingModal } from '@/features/auth/OnboardingModal';
import { AiVoiceAssistant } from '@/features/assistant/AiVoiceAssistant';
import { syncOfflineExpenses, triggerBudgetPushNotification } from '@/lib/pwa';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/reports', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Money',
    items: [
      { to: '/expenses', label: 'Expenses', icon: Receipt },
      { to: '/income', label: 'Income & Allowance', icon: Wallet },
      { to: '/budgets', label: 'Budgets', icon: PiggyBank },
      { to: '/savings', label: 'Savings', icon: Landmark },
      { to: '/goals', label: 'Savings Goals', icon: Target },
      { to: '/import', label: 'Import CSV / SMS', icon: FileSpreadsheet },
    ],
  },
  {
    label: 'Together',
    items: [
      { to: '/friends', label: 'Friends', icon: UserPlus },
      { to: '/chat', label: 'Trip Chat', icon: MessageCircle },
      { to: '/groups', label: 'Group Splits', icon: Users },
      { to: '/parent', label: 'Parent Mode', icon: Shield },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/simulator', label: 'What-If Simulator', icon: Sliders },
      { to: '/wrapped', label: 'Monthly Wrapped', icon: Sparkles },
      { to: '/gamification', label: 'Streaks & Badges', icon: Trophy },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/categories', label: 'Categories', icon: Tag },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onOnline = async () => {
      const synced = await syncOfflineExpenses();
      if (synced > 0) {
        toast.success(`Synced ${synced} offline expense(s)!`);
        queryClient.invalidateQueries({ queryKey: ['expenses'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
    };
  }, [queryClient]);

  const now = new Date();
  const { data: budgets = [] } = useQuery({
    queryKey: ['budgets', now.getMonth() + 1, now.getFullYear()],
    queryFn: () => budgetApi.list(now.getMonth() + 1, now.getFullYear()),
  });

  const alerts = budgets.filter((b) => b.alertLevel !== 'OK');
  const exceededCount = alerts.filter((a) => a.alertLevel === 'EXCEEDED_100').length;
  const notifiedExceededRef = useRef(0);

  useEffect(() => {
    if (exceededCount > 0 && exceededCount !== notifiedExceededRef.current) {
      notifiedExceededRef.current = exceededCount;
      triggerBudgetPushNotification(
        'SpendWise Budget Alert',
        `You have exceeded ${exceededCount} monthly budget(s).`
      ).catch(() => undefined);
    }
  }, [exceededCount]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/expenses?search=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between py-4">
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        <div className={cn('flex items-center gap-3 px-4 mb-6', collapsed && !isMobile && 'justify-center px-2')}>
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-primary-foreground shadow-glow">
              <CreditCard className="h-5 w-5" />
            </div>
            {(!collapsed || isMobile) && (
              <div className="flex flex-col">
                <span className="text-base font-bold tracking-tight text-foreground">SpendWise</span>
                <span className="text-[11px] font-medium text-muted-foreground">Student Finance</span>
              </div>
            )}
          </Link>
        </div>

        <nav className="px-2.5" aria-label="Main navigation">
          {NAV_GROUPS.map((group, gi) => (
            <div key={group.label} className={cn(gi > 0 && 'mt-4')}>
              {(!collapsed || isMobile) ? (
                <p className="px-3 pb-1.5 text-xs font-semibold text-muted-foreground/80">{group.label}</p>
              ) : (
                gi > 0 && <div className="mx-3 mb-2 border-t" />
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => isMobile && setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all',
                          isActive
                            ? 'bg-accent text-accent-foreground'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                          collapsed && !isMobile && 'justify-center px-2'
                        )
                      }
                      title={collapsed && !isMobile ? item.label : undefined}
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                              isActive
                                ? 'bg-primary text-primary-foreground shadow-glow'
                                : 'bg-muted/70 text-muted-foreground group-hover:text-foreground'
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="px-2.5 space-y-2">
        {installPrompt && (!collapsed || isMobile) && (
          <button
            type="button"
            onClick={async () => {
              const p = installPrompt as unknown as { prompt: () => Promise<void> };
              await p.prompt();
              setInstallPrompt(null);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
          >
            <Download className="h-3.5 w-3.5" /> Install App
          </button>
        )}
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border bg-background/60 px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" /><span>Collapse</span></>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col border-r bg-card/80 backdrop-blur-sm transition-all duration-200 sticky top-0 h-screen shrink-0',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 left-0 z-50 w-64 border-r bg-card shadow-elevated"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent isMobile />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-card/80 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleSearch} className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search expenses, notes, receipts..."
                aria-label="Search expenses"
                className="h-9 w-full rounded-lg border border-input bg-background/70 pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
                aria-label="Budget alerts"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                    {alerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border bg-card p-3 shadow-elevated z-40">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b">
                    <span className="text-sm font-semibold">Budget Alerts</span>
                    <Link
                      to="/budgets"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      All budgets are within healthy limits.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {alerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="rounded-lg border bg-muted/40 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between font-medium">
                            <span>{alert.overall ? 'Overall Monthly Budget' : alert.category?.name}</span>
                            <span
                              className={
                                alert.alertLevel === 'EXCEEDED_100' ? 'text-destructive' : 'text-warning'
                              }
                            >
                              {alert.percentageUsed.toFixed(0)}%
                            </span>
                          </div>
                          <p className="text-muted-foreground mt-0.5">
                            {alert.alertLevel === 'EXCEEDED_100'
                              ? 'Budget limit exceeded!'
                              : 'Approaching budget limit (80%+)'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-lg border bg-background px-2.5 py-1.5 hover:bg-muted transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                  {getInitials(user?.fullName || 'SW')}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold leading-none">{user?.fullName}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">{user?.userCode ?? user?.currency}</p>
                </div>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border bg-card p-1.5 shadow-elevated z-40">
                  <div className="px-2.5 py-2 border-b mb-1">
                    <p className="text-xs font-semibold truncate">{user?.fullName}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                    {user?.userCode && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(user.userCode ?? '').then(
                            () => toast.success('SpendWise ID copied'),
                            () => toast.error('Could not copy')
                          );
                        }}
                        className="mt-1.5 inline-flex w-full items-center justify-between rounded-md bg-primary/10 px-2 py-1 text-[11px] font-semibold tabular-nums text-primary"
                      >
                        {user.userCode} <span>Copy</span>
                      </button>
                    )}
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium hover:bg-muted"
                  >
                    <Settings className="h-3.5 w-3.5" /> Profile & Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 p-4 pb-28 sm:p-6 sm:pb-10 lg:p-8">
          <Outlet />
        </main>
      </div>

      {user && !user.onboardingCompleted && <OnboardingModal />}
      {user && location.pathname !== '/chat' && <AiVoiceAssistant />}
    </div>
  );
}
