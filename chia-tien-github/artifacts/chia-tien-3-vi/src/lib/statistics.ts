import type { HistoryEntry } from '@/lib/persistence';
import { splitCash } from '@/lib/splitMoney';

export type StatisticsRange = '7' | '30' | 'all';

export interface TimedPoint {
  id: string;
  timestamp: string;
  label: string;
}

export interface SavingsPoint extends TimedPoint {
  balance: number;
  kind: HistoryEntry['kind'];
  amount: number;
  reason?: string;
}

export interface SplitPoint extends TimedPoint {
  needs: number;
  spending: number;
}

export function parseHistoryDate(timestamp: string): Date {
  return new Date(timestamp);
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatCalendarDay(date: Date): string {
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

export function formatAxisMoney(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${new Intl.NumberFormat('vi-VN', {
      maximumFractionDigits: 1,
    }).format(value / 1_000_000)}tr`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${new Intl.NumberFormat('vi-VN', {
      maximumFractionDigits: 1,
    }).format(value / 1_000)}k`;
  }
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(
    value,
  );
}

export function filterHistoryByRange(
  history: HistoryEntry[],
  range: StatisticsRange,
  now = new Date(),
): HistoryEntry[] {
  if (range === 'all') return history;
  const days = Number(range);
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - (days - 1),
  );
  return history.filter((entry) => {
    const date = parseHistoryDate(entry.timestamp);
    return !Number.isNaN(date.getTime()) && date >= start && date <= now;
  });
}

function assignLabels<T extends TimedPoint>(points: T[]): T[] {
  const perDay = new Map<string, number>();
  points.forEach((point) => {
    const date = parseHistoryDate(point.timestamp);
    const key = localDateKey(date);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  });

  return points.map((point) => {
    const date = parseHistoryDate(point.timestamp);
    const dateLabel = formatCalendarDay(date);
    const label =
      (perDay.get(localDateKey(date)) ?? 0) > 1
        ? `${dateLabel} ${new Intl.DateTimeFormat('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).format(date)}`
        : dateLabel;
    return { ...point, label };
  });
}

function walletAmount(entry: HistoryEntry, walletId: 'savings' | 'needs' | 'spending'): number {
  const savedWallet = entry.wallets?.find((wallet) => wallet.id === walletId);
  if (savedWallet) return savedWallet.total;
  if (entry.kind !== 'split') return 0;
  return splitCash(entry.counts).wallets.find((wallet) => wallet.id === walletId)?.total ?? 0;
}

export function buildSavingsTimeline(
  history: HistoryEntry[],
  currentBalance: number,
): SavingsPoint[] {
  const chronological = [...history]
    .filter((entry) => !Number.isNaN(parseHistoryDate(entry.timestamp).getTime()))
    .sort(
      (left, right) =>
        parseHistoryDate(left.timestamp).getTime() -
        parseHistoryDate(right.timestamp).getTime(),
    );
  let balance = currentBalance;
  const reversed: SavingsPoint[] = [];

  [...chronological].reverse().forEach((entry) => {
    const amount =
      entry.kind === 'split' ? walletAmount(entry, 'savings') : entry.total;
    reversed.push({
      id: entry.id,
      timestamp: entry.timestamp,
      label: '',
      balance,
      kind: entry.kind,
      amount,
      reason: entry.reason,
    });
    balance += entry.kind === 'withdrawal' ? amount : -amount;
  });

  return assignLabels(reversed.reverse());
}

export function buildSplitTimeline(history: HistoryEntry[]): SplitPoint[] {
  const chronological = history
    .filter(
      (entry) =>
        entry.kind === 'split' &&
        !Number.isNaN(parseHistoryDate(entry.timestamp).getTime()),
    )
    .slice()
    .sort(
      (left, right) =>
        parseHistoryDate(left.timestamp).getTime() -
        parseHistoryDate(right.timestamp).getTime(),
    );

  return assignLabels(
    chronological.map((entry) => ({
      id: entry.id,
      timestamp: entry.timestamp,
      label: '',
      needs: walletAmount(entry, 'needs'),
      spending: walletAmount(entry, 'spending'),
    })),
  );
}

