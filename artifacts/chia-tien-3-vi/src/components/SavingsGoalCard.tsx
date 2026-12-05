import { CalendarClock, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import type { SavingsGoal } from '@/lib/persistence';

export interface SavingsGoalCardProps {
  goal: SavingsGoal | null;
  currentAmount: number;
  onCreate: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const money = (value: number) => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Math.round(value))}đ`;

export function SavingsGoalCard({ goal, currentAmount, onCreate, onEdit, onDelete }: SavingsGoalCardProps) {
  if (!goal) return (
    <section className="feature-card" aria-label="Mục tiêu tiết kiệm">
      <div className="feature-heading">
        <div><div className="eyebrow">Điều bạn đang hướng tới</div><h2>Đặt mục tiêu tiết kiệm</h2><p className="feature-muted feature-small">Chọn một điều đáng mong chờ để theo dõi từng bước.</p></div>
        <Target size={22} aria-hidden="true" />
      </div>
      <button className="feature-button feature-button-primary" onClick={onCreate} data-testid="button-create-savings-goal"><Plus size={17} /> Tạo mục tiêu</button>
    </section>
  );
  const progress = Math.min(100, Math.max(0, currentAmount / goal.amount * 100));
  const remaining = Math.max(0, goal.amount - currentAmount);
  const today = new Date();
  const due = goal.dueDate ? new Date(`${goal.dueDate}T00:00:00`) : null;
  const daysLeft = due ? Math.ceil((new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000) : null;
  const overdue = daysLeft !== null && daysLeft < 0 && remaining > 0;
  const dailySuggestion = daysLeft !== null && daysLeft >= 0 && remaining > 0 ? Math.ceil(remaining / Math.max(1, daysLeft)) : null;
  const complete = currentAmount >= goal.amount;
  const dueText = daysLeft === null ? 'Chưa đặt ngày cần đạt' : daysLeft === 0 ? 'Đến hạn hôm nay' : daysLeft > 0 ? `Còn ${daysLeft} ngày` : `Quá hạn ${Math.abs(daysLeft)} ngày`;

  return (
    <section className="feature-card" aria-label="Mục tiêu tiết kiệm" data-testid="card-savings-goal">
      <div className="feature-heading">
        <div><div className="eyebrow">Điều bạn đang hướng tới</div><h2 data-testid="text-goal-name">{goal.name}</h2></div>
        <div className="feature-actions">
          <button className="feature-button" onClick={onEdit} aria-label="Sửa mục tiêu" data-testid="button-edit-savings-goal"><Pencil size={16} /> Sửa</button>
          <button className="feature-button feature-button-danger" onClick={onDelete} aria-label="Xóa mục tiêu" data-testid="button-delete-savings-goal"><Trash2 size={16} /> Xóa</button>
        </div>
      </div>
      <div className="goal-summary" style={{ marginTop: 18 }}>
        <div><div className="goal-percent" data-testid="text-goal-progress">{complete ? '100%' : `${progress.toFixed(0)}%`}</div><div className="feature-small feature-muted">{money(currentAmount)} / {money(goal.amount)}</div></div>
        <div style={{ textAlign: 'right' }}><strong data-testid="text-goal-remaining">{complete ? 'Đã đủ mục tiêu' : `Còn ${money(remaining)}`}</strong><div className="feature-small feature-muted">Số tiền còn lại</div></div>
      </div>
      <div className={`goal-progress${overdue ? ' overdue' : ''}`} role="progressbar" aria-label={`Tiến độ mục tiêu ${goal.name}`} aria-valuenow={Math.min(100, progress)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div>
      {complete ? <p className="goal-alert" data-testid="text-goal-success">🎉 Đạt mục tiêu</p> : (
        <div className={overdue ? 'goal-alert' : 'feature-small feature-muted'} data-testid="text-goal-due">
          <CalendarClock size={15} style={{ verticalAlign: '-3px', marginRight: 6 }} />{dueText}
          {dailySuggestion !== null && <span data-testid="text-goal-daily"> · Cần tiết kiệm thêm khoảng {money(dailySuggestion)}/ngày</span>}
        </div>
      )}
    </section>
  );
}

export default SavingsGoalCard;
