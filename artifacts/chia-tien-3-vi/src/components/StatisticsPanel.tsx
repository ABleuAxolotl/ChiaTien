import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart, Legend, LabelList } from 'recharts';
import type { HistoryEntry, SavingsGoal, SpendingLimits } from '@/lib/persistence';
import { buildSavingsTimeline, buildSplitTimeline, filterHistoryByRange, formatAxisMoney, type StatisticsRange } from '@/lib/statistics';
import { formatMoney } from '@/lib/splitMoney';

export interface StatisticsPanelProps {
  history: HistoryEntry[];
  currentBalance: number;
  goal: SavingsGoal | null;
  limits: SpendingLimits;
}

const fullMoney = (amount: number) => formatMoney(amount);
const localDateTime = (value: string) => new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));

// Ngày ở dòng trên, giờ ở dòng dưới.
function DateTick({ x, y, payload }: any) {
  const [date, time] = String(payload.value).split(' ');
  return <text x={x} y={y} textAnchor="middle" fill="hsl(var(--muted-foreground))" fontSize={12}>
    <tspan x={x} dy="0.9em">{date}</tspan>
    {time && <tspan x={x} dy="1.3em">{time}</tspan>}
  </text>;
}

const barLabel = (value: number) => (value > 0 ? formatAxisMoney(value) : '');

export function StatisticsPanel({ history, currentBalance, goal, limits }: StatisticsPanelProps) {
  const [range, setRange] = useState<StatisticsRange>('30');
  const filteredHistory = useMemo(() => filterHistoryByRange(history, range), [history, range]);
  const matchingIds = useMemo(() => new Set(filteredHistory.map((entry) => entry.id)), [filteredHistory]);
  const savings = useMemo(() => buildSavingsTimeline(history, currentBalance).filter((point) => matchingIds.has(point.id)), [history, currentBalance, matchingIds]);
  const splits = useMemo(() => buildSplitTimeline(filteredHistory), [filteredHistory]);
  const hasData = filteredHistory.length > 0;
  const yMax = Math.max(goal?.amount ?? 0, ...savings.map((point) => point.balance), 1);
  const splitYMax = Math.max(
    limits.needs.max ?? 0,
    limits.needs.min ?? 0,
    limits.spending.max ?? 0,
    limits.spending.min ?? 0,
    ...splits.map((point) => Math.max(point.needs, point.spending)),
    1,
  );
  const rangeOptions: Array<{ value: StatisticsRange; label: string }> = [{ value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }, { value: 'all', label: 'Tất cả' }];
  return <section className="feature-card" aria-labelledby="statistics-heading" data-testid="panel-statistics">
    <div className="feature-heading"><div><div className="eyebrow">Nhìn lại dòng tiền</div><h2 id="statistics-heading">Thống kê</h2><p className="feature-muted feature-small">Theo dõi số dư và từng lần chia.</p></div></div>
    <div className="statistics-toolbar"><div className="range-toggle" role="group" aria-label="Khoảng thời gian thống kê">{rangeOptions.map((option) => <button key={option.value} type="button" aria-pressed={range === option.value} onClick={() => setRange(option.value)} data-testid={`button-statistics-range-${option.value}`}>{option.label}</button>)}</div></div>
    {!hasData ? <div className="chart-empty" data-testid="empty-statistics">Chưa có dữ liệu để vẽ biểu đồ</div> : <div className="statistics-charts">
      <article className="chart-card" aria-label="Biểu đồ số dư tiết kiệm">
        <h3>Số dư heo đất</h3>
        {savings.length === 0 ? <div className="chart-empty" data-testid="empty-savings-chart">Chưa có dữ liệu để vẽ biểu đồ</div> : <div className="chart-scroll"><div className="chart-inner" style={{ minWidth: Math.max(320, savings.length * 74) }} data-testid="chart-savings">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={savings} margin={{ top: 10, right: 18, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="label" interval={0} height={40} padding={{ left: 40, right: 40 }} tick={<DateTick />} axisLine={{ stroke: 'hsl(var(--border))' }} tickLine={false} />
              <YAxis domain={[0, yMax]} padding={{ top: 22, bottom: 22 }} tickFormatter={(value) => formatAxisMoney(Number(value))} width={58} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 13 }} axisLine={false} tickLine={false} />
              <Tooltip content={({ active, payload }) => active && payload?.length ? <div className="chart-tooltip"><strong>{localDateTime(payload[0].payload.timestamp)}</strong><div>{payload[0].payload.kind === 'split' ? 'Đã thêm vào tiết kiệm' : 'Đã rút khỏi heo đất'}: {fullMoney(payload[0].payload.amount)}</div>{payload[0].payload.reason && <div>Lý do: {payload[0].payload.reason}</div>}<div>Số dư sau giao dịch: {fullMoney(payload[0].payload.balance)}</div></div> : null} />
              {goal && <ReferenceLine y={goal.amount} stroke="#bf922b" strokeDasharray="6 5" label={{ value: goal.name, fill: '#8b6a1d', fontSize: 13, position: 'insideTopRight' }} />}
              <Line type="monotone" dataKey="balance" stroke="#438764" strokeWidth={3} dot={{ r: 4, fill: '#438764', stroke: 'hsl(var(--card))', strokeWidth: 2 }} activeDot={{ r: 6 }}>
                <LabelList content={({ x, y, index }: any) => {
                  const point = savings[index];
                  if (!point) return null;
                  const reason = point.reason && point.reason.length > 16 ? `${point.reason.slice(0, 15)}…` : point.reason;
                  return <g textAnchor="middle" fontSize={12}>
                    <text x={x} y={Number(y) - 10} fill="hsl(var(--foreground))" fontWeight={700}>{formatAxisMoney(point.balance)}</text>
                    {reason && <text x={x} y={Number(y) + 18} fill="hsl(var(--muted-foreground))">{reason}</text>}
                  </g>;
                }} />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </div></div>}
        {savings.filter((point) => point.kind === 'withdrawal' && point.reason).map((point) => <p className="feature-small feature-muted" key={point.id}>Rút {point.label}: {fullMoney(point.amount)} · {point.reason}</p>)}
      </article>
      <article className="chart-card" aria-label="Biểu đồ các ví nhu cầu và chi tiêu">
        <h3>Nhu cầu và chi tiêu mỗi lần chia</h3>
        {splits.length === 0 ? <div className="chart-empty" data-testid="empty-split-chart">Chưa có dữ liệu để vẽ biểu đồ</div> : <div className="chart-scroll"><div className="chart-inner" style={{ minWidth: Math.max(320, splits.length * 74) }} data-testid="chart-splits">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={splits} margin={{ top: 10, right: 18, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="label" interval={0} height={40} tick={<DateTick />} axisLine={{ stroke: 'hsl(var(--border))' }} tickLine={false} />
              <YAxis domain={[0, splitYMax]} tickFormatter={(value) => formatAxisMoney(Number(value))} width={58} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 13 }} axisLine={false} tickLine={false} />
              <Tooltip content={({ active, payload }) => active && payload?.length ? <div className="chart-tooltip"><strong>{localDateTime(payload[0].payload.timestamp)}</strong>{payload.map((item) => <div key={String(item.dataKey)}>{item.name}: {fullMoney(Number(item.value))}</div>)}</div> : null} />
              <Legend />
              {limits.needs.max !== null && <ReferenceLine y={limits.needs.max} stroke="#527f9d" strokeDasharray="6 5" label={{ value: 'Tối đa Nhu cầu', fill: '#527f9d', fontSize: 13 }} />}
              {limits.needs.min !== null && <ReferenceLine y={limits.needs.min} stroke="#527f9d" strokeDasharray="2 5" label={{ value: 'Tối thiểu Nhu cầu', fill: '#527f9d', fontSize: 13 }} />}
              {limits.spending.max !== null && <ReferenceLine y={limits.spending.max} stroke="#d28b3e" strokeDasharray="6 5" label={{ value: 'Tối đa Chi tiêu', fill: '#d28b3e', fontSize: 13 }} />}
              {limits.spending.min !== null && <ReferenceLine y={limits.spending.min} stroke="#d28b3e" strokeDasharray="2 5" label={{ value: 'Tối thiểu Chi tiêu', fill: '#d28b3e', fontSize: 13 }} />}
              <Bar dataKey="needs" name="Nhu cầu" fill="#527f9d" radius={[5, 5, 0, 0]} isAnimationActive={false}><LabelList dataKey="needs" position="inside" formatter={barLabel} fill="#fff" fontSize={13} fontWeight={700} /></Bar>
              <Bar dataKey="spending" name="Chi tiêu" fill="#d28b3e" radius={[5, 5, 0, 0]} isAnimationActive={false}><LabelList dataKey="spending" position="inside" formatter={barLabel} fill="#fff" fontSize={13} fontWeight={700} /></Bar>
            </BarChart>
          </ResponsiveContainer>
        </div></div>}
      </article>
    </div>}
  </section>;
}

export default StatisticsPanel;
