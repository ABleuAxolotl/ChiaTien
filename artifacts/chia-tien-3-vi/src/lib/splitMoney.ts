export const DENOMINATIONS = [
  500_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000,
] as const;

export type Denomination = (typeof DENOMINATIONS)[number];
export type CashCounts = Record<Denomination, number>;
export type WalletId = "savings" | "needs" | "spending";

export interface WalletResult {
  id: WalletId;
  targetPercent: number;
  target: number;
  total: number;
  counts: CashCounts;
  actualPercent: number;
}

export interface Distribution {
  total: number;
  wallets: WalletResult[];
  notes: string[];
}

export function emptyCashCounts(): CashCounts {
  return Object.fromEntries(DENOMINATIONS.map((value) => [value, 0])) as CashCounts;
}

export function formatMoney(value: number): string {
  return `${new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 0,
  }).format(Math.round(value))}đ`;
}

export function formatDenomination(value: Denomination): string {
  return `${value / 1_000}k`;
}

function cleanCounts(counts: CashCounts): CashCounts {
  return Object.fromEntries(
    DENOMINATIONS.map((denomination) => {
      const count = counts[denomination];
      return [
        denomination,
        Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0,
      ];
    }),
  ) as CashCounts;
}

function totalFor(counts: CashCounts): number {
  return DENOMINATIONS.reduce(
    (total, denomination) => total + denomination * counts[denomination],
    0,
  );
}

export interface Bound { on: boolean; min: number | null; max: number | null }
export type Ratios = Record<WalletId, number>;
// Giữ tên SpendingLimits / spendingLimits để dữ liệu và đồng bộ cũ vẫn dùng được.
export interface SpendingLimits {
  ratios: Ratios;
  accept: Record<WalletId, Denomination[]>;
  bounds: Record<WalletId, Bound>;
}

export const WALLET_IDS: WalletId[] = ["savings", "needs", "spending"];

export function emptySpendingLimits(): SpendingLimits {
  return {
    ratios: { savings: 50, needs: 30, spending: 20 },
    bounds: {
      savings: { on: false, min: null, max: null },
      needs: { on: false, min: null, max: null },
      spending: { on: false, min: null, max: null },
    },
    accept: {
      savings: DENOMINATIONS.filter((d) => d >= 50_000),
      needs: DENOMINATIONS.filter((d) => d >= 10_000),
      spending: [...DENOMINATIONS],
    },
  };
}

// Chia từng tờ sao cho tổng ba ví lệch tỉ lệ ít nhất.
export function splitCash(
  input: CashCounts,
  settings: SpendingLimits = emptySpendingLimits(),
): Distribution {
  const counts = cleanCounts(input);
  const total = totalFor(counts);
  const targets = WALLET_IDS.map((id) => (total * settings.ratios[id]) / 100);
  const orphans = new Set<Denomination>();

  const notesAboutBounds: string[] = [];
  const range = WALLET_IDS.map((id) => {
    const { on, min, max } = settings.bounds[id];
    if (on && min !== null && max !== null && min > max) {
      notesAboutBounds.push("Có ví đặt tối thiểu lớn hơn tối đa nên giới hạn của ví đó được bỏ qua.");
      return { min: 0, max: Infinity };
    }
    return { min: (on && min) || 0, max: on && max !== null ? max : Infinity };
  });
  // Ví bị chặn bởi giới hạn thì phần chênh được chia lại cho các ví còn lại theo tỉ lệ.
  const free = new Set([0, 1, 2]);
  for (let round = 0; round < 3; round += 1) {
    const used = [0, 1, 2].reduce((n, i) => n + (free.has(i) ? 0 : targets[i]!), 0);
    const share = [...free].reduce((n, i) => n + settings.ratios[WALLET_IDS[i]!], 0);
    for (const i of free) targets[i] = share ? ((total - used) * settings.ratios[WALLET_IDS[i]!]) / share : 0;
    const hit = [...free].find((i) => targets[i]! < range[i]!.min || targets[i]! > range[i]!.max);
    if (hit === undefined) break;
    targets[hit] = Math.min(range[hit]!.max, Math.max(range[hit]!.min, targets[hit]!));
    free.delete(hit);
  }
  const above = (sums: number[]) => sums.reduce((n, v, i) => n + Math.max(0, v - range[i]!.max), 0);
  const broken = (sums: number[]) => above(sums) + sums.reduce((n, v, i) => n + Math.max(0, range[i]!.min - v), 0);

  type State = { sums: number[]; path: { bill: Denomination; wallet: number; prev: State["path"] } | null };
  let states: State[] = [{ sums: [0, 0, 0], path: null }];
  const over = (sums: number[]) => sums.reduce((n, v, i) => n + Math.max(0, v - targets[i]!), 0);
  const spread = (sums: number[]) => sums.reduce((n, v, i) => n + (targets[i]! - v) ** 2, 0);

  for (const bill of DENOMINATIONS) {
    let allowed = [0, 1, 2].filter((i) => settings.accept[WALLET_IDS[i]!].includes(bill));
    if (allowed.length === 0) {
      allowed = [2];
      if (counts[bill] > 0) orphans.add(bill);
    }
    for (let n = 0; n < counts[bill]; n += 1) {
      const next = new Map<string, State>();
      for (const state of states) {
        for (const wallet of allowed) {
          const sums = [...state.sums];
          sums[wallet]! += bill;
          const key = sums.join("|");
          if (!next.has(key)) next.set(key, { sums, path: { bill, wallet, prev: state.path } });
        }
      }
      states = [...next.values()];
      if (states.length > 1500) {
        states.sort((a, b) => above(a.sums) - above(b.sums) || over(a.sums) - over(b.sums) || spread(a.sums) - spread(b.sums));
        states.length = 1500;
      }
    }
  }

  const off = (sums: number[]) => sums.reduce((n, v, i) => n + Math.abs(v - targets[i]!), 0);
  const best = states.reduce((a, b) =>
    (broken(b.sums) - broken(a.sums) || off(b.sums) - off(a.sums) || a.sums[0]! - b.sums[0]! || a.sums[1]! - b.sums[1]!) < 0 ? b : a,
  );
  const allocation = [emptyCashCounts(), emptyCashCounts(), emptyCashCounts()];
  for (let step = best.path; step; step = step.prev) allocation[step.wallet]![step.bill] += 1;

  const wallets: WalletResult[] = WALLET_IDS.map((id, i) => ({
    id,
    targetPercent: settings.ratios[id],
    target: targets[i]!,
    counts: allocation[i]!,
    total: best.sums[i]!,
    actualPercent: total === 0 ? 0 : (best.sums[i]! / total) * 100,
  }));
  const notes: string[] = [...notesAboutBounds];
  if (broken(best.sums) > 0) {
    notes.push("Không thể đáp ứng hết giới hạn tối thiểu/tối đa với các tờ hiện có.");
  }
  if (orphans.size > 0) {
    notes.push(`Chưa ví nào được tích tờ ${[...orphans].map(formatDenomination).join(", ")} nên các tờ này vào Chi tiêu.`);
  }
  if (off(best.sums) >= 1) {
    notes.push("Với các tờ hiện có và mệnh giá đã tích, đây là cách chia gần tỉ lệ đã chọn nhất.");
  }
  return { total, wallets, notes };
}
