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

const HIGH_DENOMINATIONS = [500_000, 200_000, 100_000, 50_000] as const;
const UNIT = 50_000;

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

function subtractCounts(left: CashCounts, right: CashCounts): CashCounts {
  return Object.fromEntries(
    DENOMINATIONS.map((denomination) => [
      denomination,
      Math.max(0, left[denomination] - right[denomination]),
    ]),
  ) as CashCounts;
}

function allocateHighBills(
  available: CashCounts,
  target: number,
): { counts: CashCounts; total: number } {
  const allocated = emptyCashCounts();
  let remaining = Math.max(0, target);

  for (const denomination of HIGH_DENOMINATIONS) {
    const count = Math.min(
      available[denomination],
      Math.floor(remaining / denomination),
    );
    allocated[denomination] = count;
    remaining -= count * denomination;
  }

  return { counts: allocated, total: totalFor(allocated) };
}

function compareSavingsCounts(left: CashCounts, right: CashCounts): number {
  const leftNotes = HIGH_DENOMINATIONS.reduce(
    (sum, denomination) => sum + left[denomination],
    0,
  );
  const rightNotes = HIGH_DENOMINATIONS.reduce(
    (sum, denomination) => sum + right[denomination],
    0,
  );
  if (leftNotes !== rightNotes) return leftNotes < rightNotes ? 1 : -1;

  for (const denomination of HIGH_DENOMINATIONS) {
    if (left[denomination] !== right[denomination]) {
      return left[denomination] > right[denomination] ? 1 : -1;
    }
  }
  return 0;
}

function chooseSavings(
  available: CashCounts,
  target: number,
  needsTarget: number,
): { savings: CashCounts; needs: CashCounts } {
  const maxSavings = allocateHighBills(available, target);
  const savingsUnits = maxSavings.total / UNIT;
  let bestSavings = maxSavings.counts;
  let bestNeeds = allocateHighBills(
    subtractCounts(available, bestSavings),
    needsTarget,
  ).counts;
  let bestNeedsTotal = totalFor(bestNeeds);

  const maxFiveHundred = Math.min(
    available[500_000],
    Math.floor(savingsUnits / 10),
  );

  for (let fiveHundred = 0; fiveHundred <= maxFiveHundred; fiveHundred += 1) {
    const unitsAfterFiveHundred = savingsUnits - fiveHundred * 10;
    const maxTwoHundred = Math.min(
      available[200_000],
      Math.floor(unitsAfterFiveHundred / 4),
    );

    for (let twoHundred = 0; twoHundred <= maxTwoHundred; twoHundred += 1) {
      const remainingUnits = unitsAfterFiveHundred - twoHundred * 4;
      const minOneHundred = Math.max(
        0,
        Math.ceil((remainingUnits - available[50_000]) / 2),
      );
      const maxOneHundred = Math.min(
        available[100_000],
        Math.floor(remainingUnits / 2),
      );

      for (
        let oneHundred = minOneHundred;
        oneHundred <= maxOneHundred;
        oneHundred += 1
      ) {
        const fifty = remainingUnits - oneHundred * 2;
        if (fifty < 0 || fifty > available[50_000]) continue;

        const savings = emptyCashCounts();
        savings[500_000] = fiveHundred;
        savings[200_000] = twoHundred;
        savings[100_000] = oneHundred;
        savings[50_000] = fifty;

        const needs = allocateHighBills(
          subtractCounts(available, savings),
          needsTarget,
        ).counts;
        const needsTotal = totalFor(needs);

        if (
          needsTotal > bestNeedsTotal ||
          (needsTotal === bestNeedsTotal &&
            compareSavingsCounts(savings, bestSavings) > 0)
        ) {
          bestSavings = savings;
          bestNeeds = needs;
          bestNeedsTotal = needsTotal;
        }
      }
    }
  }

  return { savings: bestSavings, needs: bestNeeds };
}

function createShortfallNote(
  label: string,
  wallet: WalletResult,
  remainingEligibleBills: CashCounts,
): string | null {
  if (wallet.total >= wallet.target || wallet.target === 0) return null;

  const nextDenomination = HIGH_DENOMINATIONS.find(
    (denomination) => remainingEligibleBills[denomination] > 0,
  );
  if (!nextDenomination) {
    return `${label} dừng ở ${formatMoney(wallet.total)} vì không còn tờ chẵn phù hợp.`;
  }

  return `${label} dừng ở ${formatMoney(wallet.total)}; thêm tờ ${formatDenomination(nextDenomination)} sẽ vượt mục tiêu ${formatMoney(wallet.target)}.`;
}

function topUpWallet(
  wallet: CashCounts,
  pool: CashCounts,
  target: number,
): { wallet: CashCounts; pool: CashCounts; added: Denomination | null } {
  const current = totalFor(wallet);
  const shortfall = target - current;
  if (target <= 0 || shortfall <= 0) return { wallet, pool, added: null };

  // Lấy tờ nhỏ nhất còn lại (vượt mục tiêu ít nhất).
  const candidate = [...HIGH_DENOMINATIONS]
    .reverse()
    .find((denomination) => pool[denomination] > 0);
  if (!candidate) return { wallet, pool, added: null };

  // Chỉ lấy nếu vượt mục tiêu ít hơn việc để thiếu.
  const overshoot = current + candidate - target;
  if (overshoot >= shortfall) return { wallet, pool, added: null };

  return {
    wallet: { ...wallet, [candidate]: wallet[candidate] + 1 },
    pool: { ...pool, [candidate]: pool[candidate] - 1 },
    added: candidate,
  };
}

export interface WalletLimit {
  min: number | null;
  max: number | null;
}

export interface SpendingLimits {
  needs: WalletLimit;
  spending: WalletLimit;
}

export function emptySpendingLimits(): SpendingLimits {
  return {
    needs: { min: null, max: null },
    spending: { min: null, max: null },
  };
}

// Tờ nhỏ nhất mà mỗi ví được nhận. Tiền lẻ (5k, 2k, 1k) luôn ở Chi tiêu.
const MIN_BILL: Record<WalletId, number> = {
  savings: 50_000,
  needs: 10_000,
  spending: 0,
};
const WALLET_LABELS: Record<WalletId, string> = {
  savings: "Tiết kiệm",
  needs: "Nhu cầu",
  spending: "Chi tiêu",
};

type Allocation = Record<WalletId, CashCounts>;
interface LimitMove {
  from: WalletId;
  to: WalletId;
  denomination: Denomination;
  reason: string;
}

function cleanLimitAmount(value: unknown): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && Math.floor(amount) > 0
    ? Math.floor(amount)
    : null;
}

function describeMoves(moves: LimitMove[]): string[] {
  const groups = new Map<
    string,
    { move: LimitMove; counts: Map<Denomination, number> }
  >();
  for (const move of moves) {
    const key = `${move.reason}|${move.from}|${move.to}`;
    const group = groups.get(key) ?? { move, counts: new Map() };
    group.counts.set(
      move.denomination,
      (group.counts.get(move.denomination) ?? 0) + 1,
    );
    groups.set(key, group);
  }
  return [...groups.values()].map(({ move, counts }) => {
    const bills = [...counts.entries()]
      .sort((left, right) => right[0] - left[0])
      .map(([denomination, count]) => `${count} tờ ${formatDenomination(denomination)}`)
      .join(", ");
    return `${move.reason}: ${WALLET_LABELS[move.from]} chuyển ${bills} sang ${WALLET_LABELS[move.to]}.`;
  });
}

interface LimitResult {
  allocation: Allocation;
  moves: LimitMove[];
  notes: string[];
  score: number;
}

function runLimits(
  start: Allocation,
  limits: SpendingLimits | undefined,
  relaxed: boolean,
): LimitResult {
  const notes: string[] = [];
  const moves: LimitMove[] = [];
  const alloc: Allocation = {
    savings: { ...start.savings },
    needs: { ...start.needs },
    spending: { ...start.spending },
  };

  const sanitize = (
    wallet: "needs" | "spending",
    raw: WalletLimit | undefined,
  ): WalletLimit => {
    const min = cleanLimitAmount(raw?.min);
    const max = cleanLimitAmount(raw?.max);
    if (min !== null && max !== null && min > max) {
      notes.push(
        `Giới hạn ${WALLET_LABELS[wallet]} không hợp lệ (tối thiểu lớn hơn tối đa) nên được bỏ qua.`,
      );
      return { min: null, max: null };
    }
    return { min, max };
  };
  const needsLimit = sanitize("needs", limits?.needs);
  const spendingLimit = sanitize("spending", limits?.spending);

  // Chưa đặt tối thiểu cho Chi tiêu: tự giữ tối thiểu mềm 50k (chỉ lấy từ Nhu cầu).
  const softSpendingMin =
    spendingLimit.min === null &&
    (spendingLimit.max === null || spendingLimit.max >= UNIT);
  const spendingMin = spendingLimit.min ?? (softSpendingMin ? UNIT : null);

  const totalOf = (wallet: WalletId) => totalFor(alloc[wallet]);
  const maxOf = (wallet: WalletId): number | null =>
    wallet === "needs"
      ? needsLimit.max
      : wallet === "spending"
        ? spendingLimit.max
        : null;
  const minOf = (wallet: WalletId): number | null =>
    wallet === "needs"
      ? needsLimit.min
      : wallet === "spending"
        ? spendingMin
        : null;
  const canHold = (wallet: WalletId, denomination: number) =>
    denomination >= MIN_BILL[wallet];
  const hasRoom = (wallet: WalletId, denomination: number) => {
    const max = maxOf(wallet);
    return max === null || totalOf(wallet) + denomination <= max;
  };
  const billsOf = (wallet: WalletId): Denomination[] =>
    DENOMINATIONS.filter((denomination) => alloc[wallet][denomination] > 0);
  const move = (
    from: WalletId,
    to: WalletId,
    denomination: Denomination,
    reason: string,
  ) => {
    alloc[from][denomination] -= 1;
    alloc[to][denomination] += 1;
    moves.push({ from, to, denomination, reason });
  };

  // Ví vượt mức tối đa: chuyển bớt tờ sang ví khác (ưu tiên từ trái sang phải).
  const shed = (from: WalletId, destinations: WalletId[], reason: string) => {
    const max = maxOf(from);
    if (max === null) return false;
    let changed = false;
    for (;;) {
      const excess = totalOf(from) - max;
      if (excess <= 0) break;
      const floor = relaxed ? 0 : (minOf(from) ?? 0);
      const options = billsOf(from)
        .map((denomination) => ({
          denomination,
          to: destinations.find(
            (wallet) =>
              canHold(wallet, denomination) && hasRoom(wallet, denomination),
          ),
        }))
        .filter(
          (option): option is { denomination: Denomination; to: WalletId } =>
            option.to !== undefined &&
            totalOf(from) - option.denomination >= floor,
        );
      if (options.length === 0) break;
      const chosen =
        options.find((option) => option.denomination <= excess) ??
        options[options.length - 1];
      move(from, chosen.to, chosen.denomination, reason);
      changed = true;
    }
    return changed;
  };

  // Ví chưa đủ mức tối thiểu: lấy thêm tờ từ các ví cho phép.
  const pull = (to: WalletId, donors: WalletId[], reason: string) => {
    const min = minOf(to);
    if (min === null) return false;
    let changed = false;
    for (;;) {
      const deficit = min - totalOf(to);
      if (deficit <= 0) break;
      const options: Array<{
        denomination: Denomination;
        from: WalletId;
        order: number;
      }> = [];
      donors.forEach((from, order) => {
        for (const denomination of billsOf(from)) {
          if (!canHold(to, denomination) || !hasRoom(to, denomination)) continue;
          if (totalOf(from) - denomination < (minOf(from) ?? 0)) continue;
          options.push({ denomination, from, order });
        }
      });
      if (options.length === 0) break;
      const covering = options.filter((option) => option.denomination >= deficit);
      const chosen = covering.length
        ? covering.reduce((best, option) =>
            option.denomination < best.denomination ||
            (option.denomination === best.denomination && option.order < best.order)
              ? option
              : best,
          )
        : options.reduce((best, option) =>
            option.denomination > best.denomination ||
            (option.denomination === best.denomination && option.order < best.order)
              ? option
              : best,
          );
      move(chosen.from, to, chosen.denomination, reason);
      changed = true;
    }
    return changed;
  };

  const spendingMaxReason =
    spendingLimit.max !== null
      ? `Chi tiêu vượt mức tối đa ${formatMoney(spendingLimit.max)}`
      : "";
  const needsMaxReason =
    needsLimit.max !== null
      ? `Nhu cầu vượt mức tối đa ${formatMoney(needsLimit.max)}`
      : "";
  const spendingMinReason =
    spendingLimit.min !== null
      ? `Chi tiêu chưa đạt mức tối thiểu ${formatMoney(spendingLimit.min)}`
      : `Chi tiêu dưới ${formatMoney(UNIT)}`;
  const needsMinReason =
    needsLimit.min !== null
      ? `Nhu cầu chưa đạt mức tối thiểu ${formatMoney(needsLimit.min)}`
      : "";
  const spendingDonors: WalletId[] =
    spendingLimit.min !== null ? ["needs", "savings"] : ["needs"];

  for (let round = 0; round < 8; round += 1) {
    let changed = false;
    if (shed("spending", ["savings", "needs"], spendingMaxReason)) changed = true;
    if (shed("needs", ["savings", "spending"], needsMaxReason)) changed = true;
    if (pull("spending", spendingDonors, spendingMinReason)) changed = true;
    if (pull("needs", ["spending", "savings"], needsMinReason)) changed = true;
    if (!changed) break;
  }

  notes.push(...describeMoves(moves));

  const unresolved: Array<{ wallet: "needs" | "spending"; min: number | null; max: number | null }> = [
    { wallet: "needs", min: needsLimit.min, max: needsLimit.max },
    { wallet: "spending", min: spendingLimit.min, max: spendingLimit.max },
  ];
  for (const { wallet, min, max } of unresolved) {
    const total = totalOf(wallet);
    if (max !== null && total > max) {
      notes.push(
        `${WALLET_LABELS[wallet]} vẫn vượt mức tối đa ${formatMoney(max)} vì không còn tờ phù hợp để chuyển đi (Tiết kiệm nhận từ 50k, Nhu cầu nhận từ 10k, tiền lẻ dưới 10k luôn ở Chi tiêu).`,
      );
    }
    if (min !== null && total < min) {
      notes.push(
        `${WALLET_LABELS[wallet]} chưa đạt mức tối thiểu ${formatMoney(min)} vì không còn tờ phù hợp để chuyển sang.`,
      );
    }
  }

  const violation = (total: number, min: number | null, max: number | null) =>
    (max !== null && total > max ? total - max : 0) +
    (min !== null && total < min ? min - total : 0);
  const score =
    violation(totalOf("needs"), needsLimit.min, needsLimit.max) +
    violation(totalOf("spending"), spendingLimit.min, spendingLimit.max);

  return { allocation: alloc, moves, notes, score };
}

// Thử cách chặt trước; nếu còn vi phạm giới hạn thì thử cách linh hoạt hơn
// (cho phép hạ tạm ví xuống dưới mức tối thiểu để lấy tờ nhỏ hơn bù lại).
function applyLimits(
  start: Allocation,
  limits: SpendingLimits | undefined,
): LimitResult {
  const strict = runLimits(start, limits, false);
  if (strict.score === 0) return strict;
  const relaxed = runLimits(start, limits, true);
  return relaxed.score < strict.score ? relaxed : strict;
}

export function splitCash(
  input: CashCounts,
  limits: SpendingLimits = emptySpendingLimits(),
): Distribution {
  const counts = cleanCounts(input);
  const total = totalFor(counts);
  const targets = {
    savings: total * 0.6,
    needs: total * 0.25,
    spending: total * 0.15,
  };

  const chosen = chooseSavings(counts, targets.savings, targets.needs);

  // Ưu tiên từ trái sang phải: Tiết kiệm trước, rồi Nhu cầu.
  let pool = subtractCounts(subtractCounts(counts, chosen.savings), chosen.needs);
  const savingsTop = topUpWallet(chosen.savings, pool, targets.savings);
  pool = savingsTop.pool;
  const needsTop = topUpWallet(chosen.needs, pool, targets.needs);
  pool = needsTop.pool;

  const beforeLimits: Allocation = {
    savings: savingsTop.wallet,
    needs: needsTop.wallet,
    spending: pool,
  };
  const limited: LimitResult =
    total > 0
      ? applyLimits(beforeLimits, limits)
      : { allocation: beforeLimits, moves: [], notes: [], score: 0 };
  const { savings, needs, spending } = limited.allocation;
  const touched = (wallet: WalletId) =>
    limited.moves.some((item) => item.from === wallet || item.to === wallet);

  const walletSpecs: Array<{
    id: WalletId;
    targetPercent: number;
    target: number;
    counts: CashCounts;
  }> = [
    {
      id: "savings",
      targetPercent: 60,
      target: targets.savings,
      counts: savings,
    },
    {
      id: "needs",
      targetPercent: 25,
      target: targets.needs,
      counts: needs,
    },
    {
      id: "spending",
      targetPercent: 15,
      target: targets.spending,
      counts: spending,
    },
  ];

  const wallets = walletSpecs.map((wallet) => ({
    ...wallet,
    total: totalFor(wallet.counts),
    actualPercent: total === 0 ? 0 : (totalFor(wallet.counts) / total) * 100,
  }));
  const savingsWallet = wallets.find((wallet) => wallet.id === "savings")!;
  const needsWallet = wallets.find((wallet) => wallet.id === "needs")!;
  const afterSavings = subtractCounts(counts, savings);
  const afterNeeds = subtractCounts(afterSavings, needs);
  const notes = [
    touched("savings")
      ? null
      : createShortfallNote("Tiết kiệm", savingsWallet, afterSavings),
    touched("needs")
      ? null
      : createShortfallNote("Nhu cầu", needsWallet, afterNeeds),
  ].filter((note): note is string => note !== null);

  if (savingsTop.added && !touched("savings")) {
    notes.push(
      `Tiết kiệm nhận thêm tờ ${formatDenomination(savingsTop.added)} (ưu tiên từ trái sang phải) nên cao hơn mục tiêu.`,
    );
  }
  if (needsTop.added && !touched("needs")) {
    notes.push(
      `Nhu cầu nhận thêm tờ ${formatDenomination(needsTop.added)} (ưu tiên từ trái sang phải) nên cao hơn mục tiêu.`,
    );
  }
  notes.push(...limited.notes);

  const spendingWallet = wallets.find((wallet) => wallet.id === "spending")!;
  if (
    total > 0 &&
    spendingWallet.actualPercent > 15 &&
    cleanLimitAmount(limits?.spending?.max) === null
  ) {
    notes.push(
      "Chi tiêu nhận toàn bộ tờ còn lại, nên tỷ lệ thực tế cao hơn mức 15%.",
    );
  }

  return { total, wallets, notes };
}
