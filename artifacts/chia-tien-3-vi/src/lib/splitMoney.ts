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

export function splitCash(input: CashCounts): Distribution {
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
  const savings = savingsTop.wallet;
  pool = savingsTop.pool;
  const needsTop = topUpWallet(chosen.needs, pool, targets.needs);
  let needs = needsTop.wallet;
  pool = needsTop.pool;
  let spending = pool;

  // Chi tiêu dưới 50k: chuyển 1 tờ nhỏ nhất của Nhu cầu sang Chi tiêu.
  let movedToSpending: Denomination | null = null;
  if (total > 0 && totalFor(spending) < UNIT) {
    const bill = [...HIGH_DENOMINATIONS]
      .reverse()
      .find((denomination) => needs[denomination] > 0);
    if (bill) {
      needs = { ...needs, [bill]: needs[bill] - 1 };
      spending = { ...spending, [bill]: spending[bill] + 1 };
      movedToSpending = bill;
    }
  }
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
    createShortfallNote("Tiết kiệm", savingsWallet, afterSavings),
    movedToSpending
      ? null
      : createShortfallNote("Nhu cầu", needsWallet, afterNeeds),
  ].filter((note): note is string => note !== null);

  if (savingsTop.added) {
    notes.push(
      `Tiết kiệm nhận thêm tờ ${formatDenomination(savingsTop.added)} (ưu tiên từ trái sang phải) nên cao hơn mục tiêu.`,
    );
  }
  if (movedToSpending) {
    notes.push(
      `Chi tiêu dưới ${formatMoney(UNIT)} nên Nhu cầu chuyển sang 1 tờ ${formatDenomination(movedToSpending)}.`,
    );
  } else if (needsTop.added) {
    notes.push(
      `Nhu cầu nhận thêm tờ ${formatDenomination(needsTop.added)} (ưu tiên từ trái sang phải) nên cao hơn mục tiêu.`,
    );
  }

  const spendingWallet = wallets.find((wallet) => wallet.id === "spending")!;
  if (total > 0 && spendingWallet.actualPercent > 15) {
    notes.push(
      "Chi tiêu nhận toàn bộ tờ còn lại, nên tỷ lệ thực tế cao hơn mức 15%.",
    );
  }

  return { total, wallets, notes };
}
