import { onlyDigits, withDots } from '@/lib/digits';
import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { SavingsGoal } from '@/lib/persistence';

export interface SavingsGoalDialogProps {
  open: boolean;
  goal: SavingsGoal | null;
  onSave: (goal: SavingsGoal) => void;
  onClose: () => void;
}

export function SavingsGoalDialog({ open, goal, onSave, onClose }: SavingsGoalDialogProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setName(goal?.name ?? '');
    setAmount(goal ? String(goal.amount) : '');
    setDueDate(goal?.dueDate ?? '');
    setError('');
  }, [open, goal]);
  if (!open) return null;
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!name.trim()) { setError('Hãy nhập tên mục tiêu.'); return; }
    if (!Number.isFinite(parsedAmount) || Math.floor(parsedAmount) <= 0) { setError('Số tiền mục tiêu phải lớn hơn 0.'); return; }
    if (dueDate && dueDate < todayKey && dueDate !== goal?.dueDate) { setError('Ngày cần đạt không thể ở trong quá khứ.'); return; }
    onSave({ name: name.trim(), amount: Math.floor(parsedAmount), dueDate: dueDate || null });
  };
  return (
    <div className="feature-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="feature-dialog" role="dialog" aria-modal="true" aria-labelledby="goal-dialog-title" data-testid="dialog-savings-goal">
        <div className="feature-dialog-head"><div><h2 id="goal-dialog-title">{goal ? 'Sửa mục tiêu' : 'Tạo mục tiêu tiết kiệm'}</h2><p>Một đích đến rõ ràng giúp bạn thấy tiến bộ mỗi ngày.</p></div><button className="feature-button" aria-label="Đóng" onClick={onClose} data-testid="button-close-goal-dialog"><X size={17} /></button></div>
        <form onSubmit={submit} className="goal-form">
          <label className="feature-label">Tên mục tiêu<input className="feature-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoFocus data-testid="input-goal-name" /></label>
          <label className="feature-label">Số tiền cần có (đồng)<input className="feature-input" type="text" inputMode="numeric" value={withDots(amount)} onChange={(event) => setAmount(onlyDigits(event.target.value))} data-testid="input-goal-amount" /></label>
          <label className="feature-label">Ngày mong muốn đạt được <span className="feature-muted" style={{ fontWeight: 400 }}>(không bắt buộc)</span><input className="feature-input" type="date" min={goal?.dueDate && goal.dueDate < todayKey ? goal.dueDate : todayKey} value={dueDate} onChange={(event) => setDueDate(event.target.value)} data-testid="input-goal-due-date" /></label>
          {error && <p className="feature-error" role="alert" data-testid="error-goal-form">{error}</p>}
          <div className="dialog-actions"><button type="button" className="feature-button" onClick={onClose} data-testid="button-cancel-goal">Để sau</button><button className="feature-button feature-button-primary" type="submit" data-testid="button-save-goal">Lưu mục tiêu</button></div>
        </form>
      </section>
    </div>
  );
}

export default SavingsGoalDialog;
