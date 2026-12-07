import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import type { SpendingLimits } from '@/lib/persistence';

export interface SpendingLimitSettingsProps {
  limits: SpendingLimits;
  onChange: (limits: SpendingLimits) => void;
}

export function SpendingLimitSettings({ limits, onChange }: SpendingLimitSettingsProps) {
  const [values, setValues] = useState({ needs: limits.needs === null ? '' : String(limits.needs), spending: limits.spending === null ? '' : String(limits.spending) });
  const [enabled, setEnabled] = useState({ needs: limits.needs !== null, spending: limits.spending !== null });
  useEffect(() => {
    setValues({ needs: limits.needs === null ? '' : String(limits.needs), spending: limits.spending === null ? '' : String(limits.spending) });
    setEnabled({ needs: limits.needs !== null, spending: limits.spending !== null });
  }, [limits.needs, limits.spending]);
  const update = (key: keyof SpendingLimits, value: string) => {
    setValues((old) => ({ ...old, [key]: value }));
    const amount = Number(value);
    onChange({ ...limits, [key]: value.trim() && Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : null });
  };
  const renderLimit = (key: 'needs' | 'spending', label: string) => {
    const isEnabled = enabled[key];
    return <div className="limit-box" key={key}>
      <div className="limit-top"><span>{label}</span><Wallet size={17} aria-hidden="true" /></div>
      <label className="feature-label">Tối đa mỗi lần chia (đồng)
        <input className="feature-input" type="number" min="1" step="1" inputMode="numeric" disabled={!isEnabled} value={values[key]} placeholder="Chưa giới hạn" onChange={(event) => update(key, event.target.value)} aria-label={`Giới hạn ${label} mỗi lần chia`} data-testid={`input-limit-${key}`} />
      </label>
      <label className="limit-switch"><input type="checkbox" checked={isEnabled} onChange={(event) => { setEnabled((old) => ({ ...old, [key]: event.target.checked })); if (!event.target.checked) { setValues((old) => ({ ...old, [key]: '' })); onChange({ ...limits, [key]: null }); } else { setValues((old) => ({ ...old, [key]: '' })); } }} data-testid={`toggle-limit-${key}`} /> Bật giới hạn cảnh báo</label>
    </div>;
  };
  return <section className="feature-card" aria-labelledby="limits-heading" data-testid="panel-spending-limits">
    <div className="feature-heading"><div><div className="eyebrow">Nhắc nhẹ, không can thiệp</div><h2 id="limits-heading">Giới hạn mỗi lần chia</h2></div></div>
    <div className="limits-grid">{renderLimit('needs', 'Nhu cầu')}{renderLimit('spending', 'Chi tiêu')}</div>
    <p className="feature-small feature-muted" style={{ margin: '14px 0 0' }} data-testid="text-limits-disclaimer">Giới hạn chỉ đưa ra cảnh báo khi vượt mức; không bao giờ thay đổi cách phân bổ tiền.</p>
  </section>;
}

export default SpendingLimitSettings;
