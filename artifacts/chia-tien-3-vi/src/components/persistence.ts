import {
  DENOMINATIONS,
  emptyCashCounts,
  emptySpendingLimits,
  type CashCounts,
  type SpendingLimits,
  type WalletId,
  type WalletResult,
} from '@/lib/splitMoney';

export type { SpendingLimits };

export const STORAGE_KEY = 'chia-tien-3-vi-state-v1';
export const BACKUP_VERSION = 1;

export interface SavingsGoal {
  name: string;
  amount: number;
  dueDate: string | null;
}

export interface HistoryEntry {
  id: string;
  kind: 'split' | 'withdrawal';
  timestamp: string;
  reason?: string;
  total: number;
  counts: CashCounts;
  wallets?: WalletResult[];
}

export interface AppData {
  piggyBank: CashCounts;
  history: HistoryEntry[];
  savingsGoal: SavingsGoal | null;
  spendingLimits: SpendingLimits;
  currentCounts: CashCounts;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCounts(value: unknown): CashCounts {
  const counts = emptyCashCounts();
  if (!isRecord(value)) return counts;

  DENOMINATIONS.forEach((denomination) => {
    const count = Number(value[denomination]);
    counts[denomination] = Number.isFinite(count)
      ? Math.max(0, Math.floor(count))
      : 0;
  });
  return counts;
}

function totalCounts(counts: CashCounts): number {
  return DENOMINATIONS.reduce(
    (total, denomination) => total + denomination * counts[denomination],
    0,
  );
}

function normalizeWallet(value: unknown): WalletResult | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  if (id !== 'savings' && id !== 'needs' && id !== 'spending') return null;

  const counts = normalizeCounts(value.counts);
  const total = Number(value.total);
  const normalizedTotal = Number.isFinite(total)
    ? Math.max(0, Math.floor(total))
    : totalCounts(counts);
  const target = Number(value.target);
  const targetPercent = Number(value.targetPercent);
  const actualPercent = Number(value.actualPercent);

  return {
    id: id as WalletId,
    counts,
    total: normalizedTotal,
    target: Number.isFinite(target) ? Math.max(0, target) : 0,
    targetPercent: Number.isFinite(targetPercent)
      ? Math.max(0, targetPercent)
      : id === 'savings'
        ? 60
        : id === 'needs'
          ? 25
          : 15,
    actualPercent: Number.isFinite(actualPercent)
      ? Math.max(0, actualPercent)
      : 0,
  };
}

export function normalizeTimestamp(value: unknown, now = new Date()): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  if (typeof value === 'string' && value.trim()) {
    const raw = value.trim();
    const vietnameseTimeFirst = raw.match(
      /^(\d{1,2}):(\d{2})\s+(\d{1,2})\s+(?:thg|tháng)\s+(\d{1,2})(?:[,\s]+(\d{4}))?$/i,
    );
    const vietnameseDateFirst = raw.match(
      /^(\d{1,2})\s+(?:thg|tháng)\s+(\d{1,2})[,\s]+(\d{1,2}):(\d{2})(?:[,\s]+(\d{4}))?$/i,
    );
    const match = vietnameseTimeFirst ?? vietnameseDateFirst;

    if (match) {
      const hour = Number(vietnameseTimeFirst ? match[1] : match[3]);
      const minute = Number(vietnameseTimeFirst ? match[2] : match[4]);
      const day = Number(vietnameseTimeFirst ? match[3] : match[1]);
      const month = Number(vietnameseTimeFirst ? match[4] : match[2]);
      const year = Number(
        match[5] ?? now.getFullYear(),
      );
      const date = new Date(year, month - 1, day, hour, minute);
      if (
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day &&
        date.getHours() === hour &&
        date.getMinutes() === minute
      ) {
        return date.toISOString();
      }
    }

    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  return now.toISOString();
}

function normalizeHistory(value: unknown, now = new Date()): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((entry, index) => {
    const counts = normalizeCounts(entry.counts);
    const kind = entry.kind === 'withdrawal' ? 'withdrawal' : 'split';
    const total = Number(entry.total);
    const wallets = Array.isArray(entry.wallets)
      ? entry.wallets
          .map(normalizeWallet)
          .filter((wallet): wallet is WalletResult => wallet !== null)
      : undefined;

    return {
      id:
        typeof entry.id === 'string' && entry.id
          ? entry.id
          : `legacy-${index}-${normalizeTimestamp(entry.timestamp, now)}`,
      kind,
      timestamp: normalizeTimestamp(entry.timestamp, now),
      total: Number.isFinite(total)
        ? Math.max(0, Math.floor(total))
        : totalCounts(counts),
      counts,
      ...(typeof entry.reason === 'string' && entry.reason ? { reason: entry.reason } : {}),
      ...(wallets ? { wallets } : {}),
    };
  });
}

function normalizeSavingsGoal(value: unknown): SavingsGoal | null {
  if (!isRecord(value)) return null;
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  const amount = Number(value.amount);
  if (!name || !Number.isFinite(amount) || Math.floor(amount) <= 0) return null;

  const dueDate =
    typeof value.dueDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.dueDate)
      ? value.dueDate
      : null;
  return { name, amount: Math.floor(amount), dueDate };
}

function normalizeSpendingLimits(value: unknown): SpendingLimits {
  const result = emptySpendingLimits();
  if (!isRecord(value)) return result;
  const { ratios, accept } = value;
  if (isRecord(ratios)) {
    const [a, b, c] = [ratios.savings, ratios.needs, ratios.spending].map(Number);
    if ([a, b, c].every((n) => Number.isFinite(n) && n! >= 0) && a! + b! + c! === 100) {
      result.ratios = { savings: a!, needs: b!, spending: c! };
    }
  }
  if (isRecord(accept)) {
    for (const id of ['savings', 'needs', 'spending'] as const) {
      const list = accept[id];
      if (Array.isArray(list)) result.accept[id] = emptySpendingLimits().accept.spending.filter((d) => list.includes(d));
    }
  }
  if (isRecord(value.bounds)) {
    const amount = (n: unknown) => (typeof n === 'number' && n > 0 ? Math.floor(n) : null);
    for (const id of ['savings', 'needs', 'spending'] as const) {
      const bound = value.bounds[id];
      if (isRecord(bound)) result.bounds[id] = { on: bound.on === true, min: amount(bound.min), max: amount(bound.max) };
    }
  }
  return result;
}

export function normalizeAppData(value: unknown, now = new Date()): AppData {
  const root = isRecord(value) && isRecord(value.data) ? value.data : value;
  const source = isRecord(root) ? root : {};
  return {
    piggyBank: normalizeCounts(source.piggyBank),
    history: normalizeHistory(source.history, now),
    savingsGoal: normalizeSavingsGoal(source.savingsGoal),
    spendingLimits: normalizeSpendingLimits(source.spendingLimits),
    currentCounts: normalizeCounts(source.currentCounts),
  };
}

export function emptyAppData(): AppData {
  return {
    piggyBank: emptyCashCounts(),
    history: [],
    savingsGoal: null,
    spendingLimits: emptySpendingLimits(),
    currentCounts: emptyCashCounts(),
  };
}

export function readAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeAppData(JSON.parse(raw)) : emptyAppData();
  } catch {
    return emptyAppData();
  }
}

export function createBackup(data: AppData): string {
  return JSON.stringify(
    {
      schemaVersion: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    },
    null,
    2,
  );
}

export function parseBackup(raw: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Tệp không phải JSON hợp lệ.');
  }

  const payload =
    isRecord(parsed) && isRecord(parsed.data) ? parsed.data : parsed;
  if (!isRecord(payload) || !('piggyBank' in payload) || !Array.isArray(payload.history)) {
    throw new Error('Tệp không có dữ liệu heo đất và lịch sử hợp lệ.');
  }
  return normalizeAppData(payload);
}

