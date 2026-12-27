import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  CalendarDays,
  Check,
  CircleHelp,
  Coins,
  History,
  PiggyBank,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DENOMINATIONS,
  emptyCashCounts,
  formatMoney,
  splitCash,
  type CashCounts,
  type Denomination,
  type Distribution,
  type WalletId,
} from '@/lib/splitMoney';
import {
  createBackup,
  parseBackup,
  readAppData,
  STORAGE_KEY,
  type AppData,
  type HistoryEntry,
  type SavingsGoal,
} from '@/lib/persistence';
import type { CloudSession } from '@/lib/cloud';
import {
  formatCalendarDay,
  localDateKey,
} from '@/lib/statistics';
import { BackupControls } from '@/components/BackupControls';
import { HistoryCalendarDialog } from '@/components/HistoryCalendarDialog';
import {
  HistoryFilterControls,
  type HistoryKindFilter,
} from '@/components/HistoryFilterControls';
import { SavingsGoalCard } from '@/components/SavingsGoalCard';
import { SavingsGoalDialog } from '@/components/SavingsGoalDialog';
import { SpendingLimitSettings } from '@/components/SpendingLimitSettings';
import { StatisticsPanel } from '@/components/StatisticsPanel';

const HIGH_DENOMINATIONS = DENOMINATIONS.filter((value) => value >= 50_000);
const WALLET_INFO: Record<
  WalletId,
  { title: string; color: string; explanation: string }
> = {
  savings: {
    title: 'Tiết kiệm',
    color: '#438764',
    explanation: 'Cất riêng cho những dự định dài hạn và ngày cần yên tâm.',
  },
  needs: {
    title: 'Nhu cầu',
    color: '#4b82a5',
    explanation: 'Dành cho những khoản cần thiết trong nhịp sống hằng ngày.',
  },
  spending: {
    title: 'Chi tiêu',
    color: '#dc9145',
    explanation: 'Một phần linh hoạt để tận hưởng và chăm sóc bản thân.',
  },
};

type DialogState =
  | 'withdraw'
  | 'clear-history'
  | 'undo'
  | 'restore'
  | 'delete-goal'
  | null;

function totalCounts(counts: CashCounts): number {
  return DENOMINATIONS.reduce(
    (total, denomination) => total + denomination * counts[denomination],
    0,
  );
}

function countEntries(counts: CashCounts): Denomination[] {
  return DENOMINATIONS.filter((denomination) => counts[denomination] > 0);
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

function dateLabel(): string {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function transactionDate(entry: HistoryEntry): Date {
  return new Date(entry.timestamp);
}

function transactionTime(entry: HistoryEntry): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(transactionDate(entry));
}

function savingsFromSplit(entry: HistoryEntry): CashCounts {
  const savedWallet = entry.wallets?.find((wallet) => wallet.id === 'savings');
  return savedWallet?.counts ?? splitCash(entry.counts).wallets.find(
    (wallet) => wallet.id === 'savings',
  )!.counts;
}

function AppScreen({ cloud }: { cloud?: CloudSession }) {
  const [saved, setSaved] = useState<AppData>(() => cloud?.initial ?? readAppData());
  const [splitReason, setSplitReason] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [distribution, setDistribution] = useState<Distribution | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [withdrawCounts, setWithdrawCounts] =
    useState<CashCounts>(emptyCashCounts);
  const [notice, setNotice] = useState('');
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<HistoryKindFilter>('all');
  const [pendingRestore, setPendingRestore] = useState<AppData | null>(null);

  const counts = saved.currentCounts;
  const currentTotal = useMemo(() => totalCounts(counts), [counts]);
  const bankTotal = useMemo(
    () => totalCounts(saved.piggyBank),
    [saved.piggyBank],
  );
  const withdrawTotal = useMemo(
    () => totalCounts(withdrawCounts),
    [withdrawCounts],
  );
  const latestTransaction = useMemo(
    () =>
      saved.history.reduce<HistoryEntry | null>((latest, entry) => {
        if (
          !latest ||
          transactionDate(entry).getTime() > transactionDate(latest).getTime()
        ) {
          return entry;
        }
        return latest;
      }, null),
    [saved.history],
  );

  useEffect(() => {
    if (cloud) {
      cloud.save(saved).catch(() => setNotice('Chưa đồng bộ được. Kiểm tra mạng rồi thử lại.'));
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      setNotice('Không thể lưu dữ liệu trên thiết bị này.');
    }
  }, [saved, cloud]);

  useEffect(
    () =>
      cloud?.subscribe((remote) => {
        setSaved(remote);
        setDistribution(null);
      }),
    [cloud],
  );

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!dialog) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDialog(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [dialog]);

  const setCurrentCounts = (next: CashCounts) => {
    setSaved((old) => ({ ...old, currentCounts: next }));
    setDistribution(null);
  };

  const changeCount = (denomination: Denomination, delta: number) => {
    setSaved((old) => ({
      ...old,
      currentCounts: {
        ...old.currentCounts,
        [denomination]: Math.max(
          0,
          old.currentCounts[denomination] + delta,
        ),
      },
    }));
    setDistribution(null);
  };

  const runSplit = () => {
    if (currentTotal <= 0) return;
    setDistribution(splitCash(counts, saved.spendingLimits));
  };

  const resetCurrent = () => {
    setCurrentCounts(emptyCashCounts());
    setNotice('Đã làm mới phần chia. Heo đất và lịch sử vẫn được giữ nguyên.');
  };

  const confirmSplit = () => {
    if (!distribution) return;
    const savedWallet = distribution.wallets.find(
      (wallet) => wallet.id === 'savings',
    );
    const entry: HistoryEntry = {
      id: makeId('split'),
      kind: 'split',
      reason: splitReason.trim() || undefined,
      timestamp: new Date().toISOString(),
      total: distribution.total,
      counts: { ...counts },
      wallets: distribution.wallets,
    };
    setSaved((old) => {
      const nextPiggy = { ...old.piggyBank };
      DENOMINATIONS.forEach((denomination) => {
        nextPiggy[denomination] += savedWallet?.counts[denomination] ?? 0;
      });
      return {
        ...old,
        piggyBank: nextPiggy,
        history: [entry, ...old.history],
        currentCounts: emptyCashCounts(),
      };
    });
    setSplitReason('');
    setDistribution(null);
    setNotice('Đã lưu lần chia. Tiền Tiết kiệm đã được thêm vào heo đất.');
  };

  const openWithdraw = () => {
    setWithdrawCounts(emptyCashCounts());
    setWithdrawReason('');
    setDialog('withdraw');
  };

  const confirmWithdraw = () => {
    if (withdrawTotal <= 0) return;
    const entry: HistoryEntry = {
      id: makeId('withdraw'),
      kind: 'withdrawal',
      reason: withdrawReason.trim() || undefined,
      timestamp: new Date().toISOString(),
      total: withdrawTotal,
      counts: { ...withdrawCounts },
    };
    setSaved((old) => {
      const nextPiggy = { ...old.piggyBank };
      HIGH_DENOMINATIONS.forEach((denomination) => {
        nextPiggy[denomination] = Math.max(
          0,
          nextPiggy[denomination] - withdrawCounts[denomination],
        );
      });
      return {
        ...old,
        piggyBank: nextPiggy,
        history: [entry, ...old.history],
      };
    });
    setDialog(null);
    setNotice(`Đã rút ${formatMoney(withdrawTotal)} khỏi heo đất.`);
  };

  const undoLatestTransaction = () => {
    if (!latestTransaction) return;
    const reversedCounts =
      latestTransaction.kind === 'split'
        ? savingsFromSplit(latestTransaction)
        : latestTransaction.counts;
    setSaved((old) => {
      const nextPiggy = { ...old.piggyBank };
      HIGH_DENOMINATIONS.forEach((denomination) => {
        nextPiggy[denomination] =
          latestTransaction.kind === 'split'
            ? Math.max(
                0,
                nextPiggy[denomination] - reversedCounts[denomination],
              )
            : nextPiggy[denomination] + reversedCounts[denomination];
      });
      return {
        ...old,
        piggyBank: nextPiggy,
        history: old.history.filter(
          (entry) => entry.id !== latestTransaction.id,
        ),
      };
    });
    setDialog(null);
    setNotice('Đã hoàn tác giao dịch gần nhất.');
  };

  const clearHistory = () => {
    setSaved((old) => ({ ...old, history: [] }));
    setDialog(null);
    setSelectedDate(null);
    setKindFilter('all');
    setNotice('Lịch sử đã được xóa. Số dư heo đất không thay đổi.');
  };

  const saveGoal = (goal: SavingsGoal) => {
    setSaved((old) => ({ ...old, savingsGoal: goal }));
    setGoalDialogOpen(false);
    setNotice('Mục tiêu tiết kiệm đã được lưu.');
  };

  const deleteGoal = () => {
    setSaved((old) => ({ ...old, savingsGoal: null }));
    setDialog(null);
    setNotice('Mục tiêu tiết kiệm đã được xóa.');
  };

  const exportData = () => {
    const blob = new Blob([createBackup(saved)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chia-tien-3-vi-${localDateKey(new Date())}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Bản sao lưu JSON đã được tải xuống.');
  };

  const readBackup = (text: string) => {
    try {
      setPendingRestore(parseBackup(text));
      setDialog('restore');
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Không thể đọc tệp sao lưu này.',
      );
    }
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    setSaved(pendingRestore);
    setDistribution(null);
    setPendingRestore(null);
    setDialog(null);
    setNotice('Dữ liệu từ bản sao lưu đã được khôi phục.');
  };

  const historyForSelectedDate = useMemo(
    () =>
      selectedDate
        ? saved.history.filter(
            (entry) =>
              localDateKey(transactionDate(entry)) === selectedDate,
          )
        : [],
    [saved.history, selectedDate],
  );
  const visibleHistory = useMemo(
    () =>
      saved.history.filter((entry) => {
        const matchesDate =
          !selectedDate ||
          localDateKey(transactionDate(entry)) === selectedDate;
        const matchesKind =
          kindFilter === 'all' || entry.kind === kindFilter;
        return matchesDate && matchesKind;
      }),
    [saved.history, selectedDate, kindFilter],
  );
  const dailySplitTotal = historyForSelectedDate
    .filter((entry) => entry.kind === 'split')
    .reduce((sum, entry) => sum + entry.total, 0);
  const dailyWithdrawalTotal = historyForSelectedDate
    .filter((entry) => entry.kind === 'withdrawal')
    .reduce((sum, entry) => sum + entry.total, 0);

  return (
    <main className="app-shell">
      <div className="page-wrap">
        <header className="topbar">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              <ArrowLeftRight size={22} strokeWidth={2.3} />
            </div>
            <div>
              <div className="brand-name">Chia tiền 3 ví</div>
              <div className="brand-caption">Tiền rõ ràng, lòng nhẹ tênh</div>
            </div>
          </div>
          <div className="date-chip" data-testid="text-today-date">
            {dateLabel()}
          </div>
        </header>

        <section className="intro">
          <div className="eyebrow">Một cách dịu dàng để quản lý tiền mặt</div>
          <h1>Tiền của bạn, có chỗ để đi.</h1>
          <p>Chia từng tờ tiền vào những điều quan trọng với bạn.</p>
        </section>

        <section className="surface piggy" aria-label="Số dư heo đất">
          <div>
            <div className="piggy-overline">
              <PiggyBank size={16} /> Heo đất tiết kiệm
            </div>
            <div className="piggy-balance" data-testid="text-piggy-balance">
              {formatMoney(bankTotal)}
            </div>
            <div
              className="piggy-details"
              data-testid="text-piggy-denominations"
            >
              {countEntries(saved.piggyBank).length ? (
                countEntries(saved.piggyBank).map((denomination) => (
                  <span className="denom-chip" key={denomination}>
                    <b>{formatMoney(denomination)}</b> ×{' '}
                    {saved.piggyBank[denomination]}
                  </span>
                ))
              ) : (
                <span className="denom-chip">Chưa có tờ tiền nào được cất</span>
              )}
            </div>
          </div>
          <button
            className="button button-soft"
            onClick={openWithdraw}
            disabled={!bankTotal}
            data-testid="button-open-withdraw"
          >
            <ArrowDownToLine size={16} /> Rút tiền
          </button>
        </section>

        <SavingsGoalCard
          goal={saved.savingsGoal}
          currentAmount={bankTotal}
          onCreate={() => setGoalDialogOpen(true)}
          onEdit={() => setGoalDialogOpen(true)}
          onDelete={() => setDialog('delete-goal')}
        />

        <section
          className="surface input-panel"
          aria-labelledby="cash-input-title"
        >
          <div className="section-heading">
            <div>
              <div className="eyebrow">Bước 01 · Nhập tiền</div>
              <h2 id="cash-input-title">Bạn có những tờ nào?</h2>
              <p>Chạm dấu cộng hoặc trừ để nhập số lượng.</p>
            </div>
            <button
              className="button button-quiet"
              onClick={resetCurrent}
              data-testid="button-reset-current"
            >
              <RotateCcw size={15} /> Làm lại
            </button>
          </div>
          <div className="denom-grid">
            {DENOMINATIONS.map((denomination) => (
              <div
                className="denom-cell"
                key={denomination}
                data-testid={`denomination-row-${denomination}`}
              >
                <div className="denom-title">
                  <span>{formatMoney(denomination)}</span>
                  <small>mỗi tờ</small>
                </div>
                <div className="stepper">
                  <button
                    aria-label={`Giảm số tờ ${formatMoney(denomination)}`}
                    onClick={() => changeCount(denomination, -1)}
                    disabled={counts[denomination] <= 0}
                    data-testid={`button-decrease-${denomination}`}
                  >
                    <span aria-hidden="true">−</span>
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={counts[denomination]}
                    aria-label={`Số tờ ${formatMoney(denomination)}`}
                    data-testid={`input-count-${denomination}`}
                    onChange={(event) => {
                      const value = Math.max(
                        0,
                        Math.floor(Number(event.target.value) || 0),
                      );
                      setCurrentCounts({
                        ...counts,
                        [denomination]: value,
                      });
                    }}
                  />
                  <button
                    aria-label={`Tăng số tờ ${formatMoney(denomination)}`}
                    onClick={() => changeCount(denomination, 1)}
                    data-testid={`button-increase-${denomination}`}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="total-line">
            <span>Tổng tiền mặt</span>
            <strong data-testid="text-input-total">
              {formatMoney(currentTotal)}
            </strong>
          </div>
        </section>

        <button
          className="button button-primary split-cta"
          onClick={runSplit}
          disabled={!currentTotal}
          data-testid="button-split"
        >
          <ArrowLeftRight size={19} /> Chia tiền vào 3 ví
        </button>

        {distribution && (
          <section
            className="results"
            aria-labelledby="result-title"
            data-testid="section-split-results"
          >
            <div className="result-header">
              <div>
                <div className="eyebrow">Bước 02 · Kết quả</div>
                <h2 id="result-title">Đây là cách chia của bạn</h2>
              </div>
              <div className="muted" data-testid="text-distribution-total">
                {formatMoney(distribution.total)}
              </div>
            </div>
            <div className="wallet-grid">
              {distribution.wallets.map((wallet) => {
                const info = WALLET_INFO[wallet.id];
                const percentage = Math.min(
                  100,
                  Math.max(0, wallet.actualPercent),
                );
                return (
                  <article
                    className="wallet-card"
                    key={wallet.id}
                    style={{
                      '--wallet-ink': info.color,
                      '--wallet-tint': `color-mix(in srgb, ${info.color} 8%, var(--background))`,
                      '--wallet-border': `color-mix(in srgb, ${info.color} 24%, var(--border))`,
                    } as CSSProperties}
                    data-testid={`card-wallet-${wallet.id}`}
                  >
                    <div className="wallet-top">
                      <span className="wallet-title">{info.title}</span>
                      <span className="wallet-target">
                        Mục tiêu {wallet.targetPercent}%
                      </span>
                    </div>
                    <div
                      className="wallet-amount"
                      data-testid={`text-wallet-total-${wallet.id}`}
                    >
                      {formatMoney(wallet.total)}
                    </div>
                    <div className="wallet-percent">
                      <span>Thực tế {wallet.actualPercent.toFixed(1)}%</span>
                      <span>{wallet.targetPercent}%</span>
                    </div>
                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-label={`Tỷ lệ ${info.title}`}
                      aria-valuenow={percentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="progress-fill"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div
                      className="wallet-notes"
                      data-testid={`text-wallet-notes-${wallet.id}`}
                    >
                      {countEntries(wallet.counts).length ? (
                        countEntries(wallet.counts).map((denomination) => (
                          <span key={denomination}>
                            {formatMoney(denomination)} ×{' '}
                            {wallet.counts[denomination]}
                          </span>
                        ))
                      ) : (
                        <span>Chưa có tờ tiền phù hợp</span>
                      )}
                    </div>
                    <p className="wallet-explainer">{info.explanation}</p>
                  </article>
                );
              })}
            </div>
            {distribution.notes.length > 0 && (
              <div
                className="allocation-notes"
                data-testid="text-allocation-notes"
              >
                <CircleHelp size={15} />
                <div>
                  {distribution.notes.map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </div>
              </div>
            )}
            <label className="feature-label">
                Lý do (không bắt buộc)
                <input className="feature-input" maxLength={100} value={splitReason} placeholder="Ví dụ: lương tháng 12" onChange={(event) => setSplitReason(event.target.value)} />
              </label>
            <div className="save-row">
              <button
                className="button button-primary"
                onClick={confirmSplit}
                data-testid="button-confirm-save"
              >
                <Check size={17} /> Xác nhận và lưu vào heo đất
              </button>
              <button
                className="button button-soft"
                onClick={resetCurrent}
                data-testid="button-reset-split"
              >
                <RotateCcw size={15} /> Bỏ kết quả
              </button>
            </div>
          </section>
        )}

        <StatisticsPanel
          history={saved.history}
          currentBalance={bankTotal}
          goal={saved.savingsGoal}
          limits={saved.spendingLimits}
        />

        <details className="settings-details">
          <summary data-testid="summary-spending-settings">
            <span>Điều chỉnh tỉ lệ chia tiền</span>
          </summary>
          <SpendingLimitSettings
            limits={saved.spendingLimits}
            onChange={(spendingLimits) => {
              setSaved((old) => ({ ...old, spendingLimits }));
              setDistribution(null);
            }}
          />
        </details>

        <section className="surface history" aria-labelledby="history-title">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Dấu vết những lần chia</div>
              <h2 id="history-title">Lịch sử</h2>
            </div>
            <div className="history-header-actions">
              {latestTransaction && (
                <button
                  className="button button-soft"
                  onClick={() => setDialog('undo')}
                  data-testid="button-undo-latest"
                >
                  <RotateCcw size={15} /> Hoàn tác giao dịch gần nhất
                </button>
              )}
              {saved.history.length > 0 && (
                <button
                  className="icon-button"
                  aria-label="Chọn ngày trong lịch sử"
                  onClick={() => setCalendarOpen(true)}
                  data-testid="button-open-history-calendar"
                >
                  <CalendarDays size={17} />
                </button>
              )}
              {saved.history.length > 0 && (
                <button
                  className="button button-quiet"
                  onClick={() => setDialog('clear-history')}
                  data-testid="button-clear-history"
                >
                  <Trash2 size={15} /> Xóa lịch sử
                </button>
              )}
            </div>
          </div>
          <HistoryFilterControls
            kindFilter={kindFilter}
            selectedDate={selectedDate}
            onKindFilterChange={setKindFilter}
            onClearDate={() => setSelectedDate(null)}
          />
          {selectedDate && (
            <div className="day-summary" data-testid="text-selected-day-totals">
              <span>
                Tổng chia {formatCalendarDay(new Date(`${selectedDate}T00:00:00`))}:{' '}
                <strong>{formatMoney(dailySplitTotal)}</strong>
              </span>
              <span>
                Tổng rút: <strong>{formatMoney(dailyWithdrawalTotal)}</strong>
              </span>
            </div>
          )}
          {visibleHistory.length ? (
            <div className="history-list" data-testid="list-history">
              {visibleHistory.map((entry) => (
                <article
                  className="history-row"
                  key={entry.id}
                  data-testid={`history-entry-${entry.id}`}
                >
                  <div className="history-main">
                    <div className="history-title">
                      {entry.kind === 'split' ? (
                        <>
                          <Coins size={15} color="#438764" /> Đã chia vào 3 ví
                        </>
                      ) : (
                        <>
                          <ArrowDownToLine size={15} color="#dc9145" /> Rút từ
                          heo đất
                        </>
                      )}
                    </div>
                    <div className="history-sub">
                      {transactionTime(entry)} ·{' '}
                      {countEntries(entry.counts)
                        .map(
                          (denomination) =>
                            `${formatMoney(denomination)} × ${entry.counts[denomination]}`,
                        )
                        .join(' · ')}
                    </div>
                    {entry.reason && <div className="history-sub">Lý do: {entry.reason}</div>}
                    {entry.kind === 'split' && entry.wallets && (
                      <div className="history-action">
                        {entry.wallets.map((wallet) => (
                          <span
                            key={wallet.id}
                            className="wallet-tag"
                            style={{
                              color: WALLET_INFO[wallet.id].color,
                              background: `color-mix(in srgb, ${WALLET_INFO[wallet.id].color} 11%, transparent)`,
                            }}
                          >
                            {WALLET_INFO[wallet.id].title}{' '}
                            {formatMoney(wallet.total)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div
                    className="history-total"
                    data-testid={`text-history-total-${entry.id}`}
                  >
                    {entry.kind === 'withdrawal' ? '−' : ''}
                    {formatMoney(entry.total)}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="history-empty" data-testid="empty-history">
              <div className="empty-mark">
                <History size={17} />
              </div>
              <strong>
                {saved.history.length
                  ? 'Không có giao dịch nào'
                  : 'Chưa có lần nào được ghi lại'}
              </strong>
              <div style={{ marginTop: 5 }}>
                {saved.history.length
                  ? 'Thử thay đổi bộ lọc ngày hoặc loại giao dịch.'
                  : 'Khi bạn xác nhận chia hoặc rút tiền, lịch sử sẽ nằm ở đây.'}
              </div>
            </div>
          )}
        </section>

        <BackupControls onExport={exportData} onImport={readBackup} />

        <p className="footnote">
          <ShieldCheck size={13} aria-hidden="true" />
          <span>{cloud ? `Đang đồng bộ với ${cloud.email}.` : 'Dữ liệu được lưu riêng trên thiết bị này.'}</span>
          {cloud && <button className="button button-quiet" onClick={cloud.signOut}>Đăng xuất</button>}
        </p>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="toast-note"
          data-testid="status-notice"
        >
          {notice}
        </div>
      )}

      <SavingsGoalDialog
        open={goalDialogOpen}
        goal={saved.savingsGoal}
        onSave={saveGoal}
        onClose={() => setGoalDialogOpen(false)}
      />

      <HistoryCalendarDialog
        open={calendarOpen}
        history={saved.history}
        selectedDate={selectedDate}
        onClose={() => setCalendarOpen(false)}
        onSelect={setSelectedDate}
      />

      {dialog === 'withdraw' && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="withdraw-title"
            data-testid="dialog-withdraw"
          >
            <div className="dialog-head">
              <div>
                <h2 id="withdraw-title">Rút tiền từ heo đất</h2>
                <p>
                  Chọn số tờ muốn lấy ra. Không thể rút nhiều hơn số đang có.
                </p>
              </div>
              <button
                className="icon-button"
                aria-label="Đóng cửa sổ"
                onClick={() => setDialog(null)}
                data-testid="button-close-withdraw"
              >
                <X size={17} />
              </button>
            </div>
            <div className="withdraw-grid">
              {HIGH_DENOMINATIONS.map((denomination) => (
                <label
                  className="withdraw-row"
                  key={denomination}
                  data-testid={`withdraw-row-${denomination}`}
                >
                  <span>{formatMoney(denomination)}</span>
                  <input
                    type="number"
                    min={0}
                    max={saved.piggyBank[denomination]}
                    step={1}
                    value={withdrawCounts[denomination] || ''}
                    placeholder="0"
                    inputMode="numeric"
                    aria-label={`Số tờ ${formatMoney(denomination)} muốn rút`}
                    data-testid={`input-withdraw-${denomination}`}
                    onChange={(event) => {
                      const value = Math.min(
                        saved.piggyBank[denomination],
                        Math.max(0, Math.floor(Number(event.target.value) || 0)),
                      );
                      setWithdrawCounts((old) => ({
                        ...old,
                        [denomination]: value,
                      }));
                    }}
                  />
                  <span className="available">
                    có {saved.piggyBank[denomination]}
                  </span>
                </label>
              ))}
            </div>
            <label className="feature-label">
                Lý do (không bắt buộc)
                <input className="feature-input" maxLength={100} value={withdrawReason} placeholder="Ví dụ: đóng tiền điện" onChange={(event) => setWithdrawReason(event.target.value)} />
              </label>
            <div className="dialog-total">
              <span>Tổng tiền rút</span>
              <strong data-testid="text-withdraw-total">
                {formatMoney(withdrawTotal)}
              </strong>
            </div>
            <div className="dialog-actions">
              <button
                className="button button-soft"
                onClick={() => setDialog(null)}
                data-testid="button-cancel-withdraw"
              >
                Để sau
              </button>
              <button
                className="button button-primary"
                onClick={confirmWithdraw}
                disabled={!withdrawTotal}
                data-testid="button-confirm-withdraw"
              >
                <ArrowDownToLine size={16} /> Xác nhận rút
              </button>
            </div>
          </section>
        </div>
      )}

      {dialog === 'clear-history' && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            className="dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-title"
            data-testid="dialog-clear-history"
          >
            <div className="dialog-head">
              <div>
                <h2 id="clear-title">Xóa toàn bộ lịch sử?</h2>
                <p>
                  Thao tác này không thể hoàn tác và sẽ không làm thay đổi tiền
                  trong heo đất.
                </p>
              </div>
              <button
                className="icon-button"
                aria-label="Đóng cửa sổ"
                onClick={() => setDialog(null)}
                data-testid="button-close-clear"
              >
                <X size={17} />
              </button>
            </div>
            <div className="dialog-actions">
              <button
                className="button button-soft"
                onClick={() => setDialog(null)}
                data-testid="button-cancel-clear"
              >
                Giữ lại
              </button>
              <button
                className="button button-danger"
                onClick={clearHistory}
                data-testid="button-confirm-clear"
              >
                <Trash2 size={15} /> Xóa lịch sử
              </button>
            </div>
          </section>
        </div>
      )}

      {(dialog === 'undo' ||
        dialog === 'restore' ||
        dialog === 'delete-goal') && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            className="dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-action-title"
            data-testid={`dialog-${dialog}`}
          >
            <div className="dialog-head">
              <div>
                <h2 id="confirm-action-title">
                  {dialog === 'undo'
                    ? 'Hoàn tác giao dịch gần nhất?'
                    : dialog === 'restore'
                      ? 'Khôi phục bản sao lưu?'
                      : 'Xóa mục tiêu tiết kiệm?'}
                </h2>
                <p>
                  {dialog === 'undo'
                    ? 'Giao dịch sẽ bị gỡ khỏi lịch sử và số dư heo đất được đưa về trước giao dịch đó.'
                    : dialog === 'restore'
                      ? 'Dữ liệu hiện tại gồm heo đất, lịch sử, mục tiêu và tỉ lệ chia sẽ được thay bằng dữ liệu trong tệp.'
                      : 'Tên mục tiêu, số tiền và ngày hạn sẽ bị xóa. Heo đất không thay đổi.'}
                </p>
              </div>
              <button
                className="icon-button"
                aria-label="Đóng cửa sổ"
                onClick={() => setDialog(null)}
                data-testid="button-close-confirm-action"
              >
                <X size={17} />
              </button>
            </div>
            <div className="dialog-actions">
              <button
                className="button button-soft"
                onClick={() => {
                  setDialog(null);
                  setPendingRestore(null);
                }}
                data-testid="button-cancel-confirm-action"
              >
                Hủy
              </button>
              <button
                className="button button-primary"
                onClick={() => {
                  if (dialog === 'undo') undoLatestTransaction();
                  if (dialog === 'restore') confirmRestore();
                  if (dialog === 'delete-goal') deleteGoal();
                }}
                data-testid="button-confirm-action"
              >
                {dialog === 'undo'
                  ? 'Hoàn tác'
                  : dialog === 'restore'
                    ? 'Khôi phục'
                    : 'Xóa mục tiêu'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default AppScreen;

