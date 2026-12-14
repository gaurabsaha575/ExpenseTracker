import './install';
import { expenseApi, type ExpensePayload } from '@/api/endpoints';

const OFFLINE_QUEUE_KEY = 'spendwise_offline_expenses';

export function registerServiceWorker(): void {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }
}

export function getOfflineExpenseQueue(): ExpensePayload[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as ExpensePayload[]) : [];
  } catch {
    return [];
  }
}

export function queueOfflineExpense(payload: ExpensePayload): void {
  const queue = getOfflineExpenseQueue();
  queue.push(payload);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
}

export async function syncOfflineExpenses(): Promise<number> {
  if (!navigator.onLine) return 0;
  const queue = getOfflineExpenseQueue();
  if (queue.length === 0) return 0;

  let synced = 0;
  const remaining: ExpensePayload[] = [];
  for (const item of queue) {
    try {
      await expenseApi.create(item);
      synced++;
    } catch {
      remaining.push(item);
    }
  }
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return synced;
}

export async function triggerBudgetPushNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }
  if (Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/icon-192.png' });
  }
}
