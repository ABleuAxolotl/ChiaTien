import { onlyDigits, withDots } from '@/lib/digits';
import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import type { SpendingLimits, WalletLimit } from '@/lib/persistence';

export interface SpendingLimitSettingsProps {
  limits: SpendingLimits;
  onChange: (limits: SpendingLimits) => void;
}

type LimitKey = 'needs' | 'spending';
type LimitField = keyof WalletLimit;

const text = (value: number | null) => (value === null ? '' : String(value));
const toAmount = (value: string): number | null => {
  const amount = Number(value);
  return value.trim() && Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : null;
};
const toValues = (limits: SpendingLimits) => ({
  needs: { min: text(limits.needs.min), max: text(limits.needs.max) },
  spending: { min: text(limits.spending.min), max: text(limits.spending.max) },
});

const HINTS: Record<LimitKey, string> = {
  needs: 'Chỉ nhận tờ từ 10k trở lên (có cả 20k và 10k), không nhận tiền lẻ.',
  spending: 'Nhận được cả tiền lẻ (5k, 2k, 1k). Phần vượt mức tối đa sẽ chuyển sang ví khác.',
};

export function SpendingLimitSettings({ limits, onChange }: SpendingLimitSettingsProps) {
  const [values, setValues] = useState(() => toValues(limits));
  const [enabled, setEnabled] = useState({
    needs: limits.needs.min !== null || limits.needs.max !== null,
    spending: limits.spending.min !== null || limits.spending.max !== null,
  });
  useEffect(() => {
    setValues(toValues(limits));
    setEnabled((old) => ({
      needs: old.needs || limits.needs.min !== null || limits.needs.max !== null,
      spending: old.spending || limits.spending.min !== null || limits.spending.max !== null,
    }));
  }, [limits.needs.min, limits.needs.max, limits.spending.min, limits.spending.max]);

  const update = (key: LimitKey, field: LimitField, value: string) => {
    setValues((old) => ({ ...old, [key]: { ...old[key], [field]: value } }));
    onChange({ ...limits, [key]: { ...limits[key], [field]: toAmount(value) } });
  };
  const toggle = (key: LimitKey, checked: boolean) => {
    setEnabled((old) => ({ ...old, [key]: checked }));
    if (!checked) {
      setValues((old) => ({ ...old, [key]: { min: '', max: '' } }));
      onChange({ ...limits, [key]: { min: null, max: null } });
    }
  };

  const renderLimit = (key: LimitKey, label: string) => {
    const isEnabled = enabled[key];
    const { min, max } = limits[key];
    const invalid = min !== null && max !== null && min > max;
    return <div className="limit-box" key={key}>
      <div className="limit-top"><span>{label}</span><Wallet size={17} aria-hidden="true" /></div>
      <label className="feature-label">Tối thiểu mỗi lần chia (đồng)
        <input className="feature-input" type="text" inputMode="numeric" disabled={!isEnabled} value={withDots(values[key].min)} placeholder="Không giới hạn" onChange={(event) => update(key, 'min', onlyDigits(event.target.value))} aria-label={`Tối thiểu ${label} mỗi lần chia`} data-testid={`input-limit-min-${key}`} />
      </label>
      <label className="feature-label">Tối đa mỗi lần chia (đồng)
        <input className="feature-input" type="text" inputMode="numeric" disabled={!isEnabled} value={withDots(values[key].max)} placeholder="Không giới hạn" onChange={(event) => update(key, 'max', onlyDigits(event.target.value))} aria-label={`Tối đa ${label} mỗi lần chia`} data-testid={`input-limit-max-${key}`} />
      </label>
      {invalid && <div className="limit-warning" data-testid={`text-limit-invalid-${key}`}>Tối thiểu đang lớn hơn tối đa nên giới hạn này sẽ được bỏ qua.</div>}
      <label className="limit-switch"><input type="checkbox" checked={isEnabled} onChange={(event) => toggle(key, event.target.checked)} data-testid={`toggle-limit-${key}`} /> Bật giới hạn nhận tiền</label>
      <p className="feature-small feature-muted" style={{ margin: '4px 0 0' }}>{HINTS[key]}</p>
    </div>;
  };

  return <section className="feature-card" aria-labelledby="limits-heading" data-testid="panel-spending-limits">
    <div className="feature-heading"><div><div className="eyebrow">Giới hạn nhận tiền</div><h2 id="limits-heading">Giới hạn mỗi lần chia</h2></div></div>
    <div className="limits-grid">{renderLimit('needs', 'Nhu cầu')}{renderLimit('spending', 'Chi tiêu')}</div>
    <p className="feature-small feature-muted" style={{ margin: '14px 0 0' }} data-testid="text-limits-disclaimer">Mỗi ví chỉ nhận số tiền trong khoảng tối thiểu đến tối đa. Phần dư được chuyển sang ví khác: tờ từ 50k vào Tiết kiệm, tờ 20k và 10k vào Nhu cầu. Tiền lẻ dưới 10k luôn ở lại Chi tiêu, nên nếu tiền lẻ đã vượt mức tối đa thì sẽ có ghi chú báo lại.</p>
  </section>;
}

export default SpendingLimitSettings;
