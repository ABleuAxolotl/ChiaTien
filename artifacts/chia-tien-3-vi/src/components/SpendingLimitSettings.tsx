import { useRef, useState } from 'react';
import { onlyDigits, withDots } from '@/lib/digits';
import { DENOMINATIONS, WALLET_IDS, emptySpendingLimits, formatDenomination, type SpendingLimits, type WalletId } from '@/lib/splitMoney';

const INFO: Record<WalletId, { name: string; color: string }> = {
  savings: { name: 'Tiết kiệm', color: '#438764' },
  needs: { name: 'Nhu cầu', color: '#527f9d' },
  spending: { name: 'Chi tiêu', color: '#d28b3e' },
};

export function SpendingLimitSettings({ limits, onChange }: { limits: SpendingLimits; onChange: (limits: SpendingLimits) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const { savings, needs } = limits.ratios;
  const [detail, setDetail] = useState(false);
  const marks = [savings, savings + needs];

  const move = (index: number, value: number) => {
    const snapped = Math.round(value / 5) * 5;
    const next = [...marks];
    next[index] = index === 0 ? Math.max(0, Math.min(next[1]!, snapped)) : Math.min(100, Math.max(next[0]!, snapped));
    if (next[index] === marks[index]) return;
    onChange({ ...limits, ratios: { savings: next[0]!, needs: next[1]! - next[0]!, spending: 100 - next[1]! } });
  };

  const toggle = (id: WalletId, bill: (typeof DENOMINATIONS)[number]) => {
    const list = limits.accept[id];
    const next = list.includes(bill) ? list.filter((d) => d !== bill) : DENOMINATIONS.filter((d) => d === bill || list.includes(d));
    onChange({ ...limits, accept: { ...limits.accept, [id]: next } });
  };

  const setBound = (id: WalletId, patch: Partial<SpendingLimits['bounds'][WalletId]>) =>
    onChange({ ...limits, bounds: { ...limits.bounds, [id]: { ...limits.bounds[id], ...patch } } });

  return <div className="feature-card" data-testid="panel-split-settings">
    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontWeight: 700 }}>
      {WALLET_IDS.map((id) => <span key={id} style={{ color: INFO[id].color }}>{INFO[id].name} {limits.ratios[id]}%</span>)}
    </div>
    <div style={{ padding: '14px 16px' }}>
      <div ref={bar} style={{ position: 'relative', height: 14, borderRadius: 7, background: `linear-gradient(90deg, ${INFO.savings.color} ${marks[0]}%, ${INFO.needs.color} ${marks[0]}% ${marks[1]}%, ${INFO.spending.color} ${marks[1]}%)` }}>
        {marks.map((mark, index) => <button
          key={index} type="button" role="slider"
          aria-label={index === 0 ? 'Ranh giới Tiết kiệm và Nhu cầu' : 'Ranh giới Nhu cầu và Chi tiêu'}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={mark}
          style={{ position: 'absolute', top: -9, left: `calc(${mark}% - 16px)`, width: 32, height: 32, minHeight: 0, padding: 0, borderRadius: '50%', background: '#fff', border: `5px solid ${index === 0 ? INFO.savings.color : INFO.spending.color}`, touchAction: 'none', cursor: 'grab', zIndex: mark > 50 ? 2 - index : 1 + index }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || !bar.current) return;
            const box = bar.current.getBoundingClientRect();
            move(index, ((e.clientX - box.left) / box.width) * 100);
          }}
          onKeyDown={(e) => {
            const step = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
            if (step) { e.preventDefault(); move(index, mark + step); }
          }}
        />)}
      </div>
    </div>

    <button type="button" className="button" aria-expanded={detail} onClick={() => setDetail(!detail)}>{detail ? 'Ẩn chi tiết' : 'Chi tiết'}</button>
    {detail && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 10 }}>
      {WALLET_IDS.map((id) => <fieldset key={id} style={{ border: '1px solid hsl(var(--border))', borderRadius: 12, padding: 12, minWidth: 0 }}>
        <legend style={{ color: INFO[id].color, fontWeight: 700 }}>{INFO[id].name}</legend>
        {(['min', 'max'] as const).map((key) => <label key={key} style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>
          {key === 'min' ? 'Tối thiểu' : 'Tối đa'} mỗi lần chia (đồng)
          <input type="text" inputMode="numeric" placeholder="Không giới hạn" value={withDots(String(limits.bounds[id][key] ?? ''))}
            onChange={(e) => setBound(id, { [key]: Number(onlyDigits(e.target.value)) || null, on: true })}
            style={{ display: 'block', width: '100%', marginTop: 4, padding: '10px 12px', borderRadius: 10, border: '1px solid hsl(var(--border))', background: 'transparent', color: 'inherit', fontSize: 16 }} />
        </label>)}
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={limits.bounds[id].on} onChange={(e) => setBound(id, { on: e.target.checked })} style={{ accentColor: INFO[id].color }} />
          Bật giới hạn nhận tiền
        </label>
      </fieldset>)}
    </div>}

    <h3 style={{ margin: '8px 0' }}>Tờ tiền có thể nhận</h3>
    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
      <thead><tr><th style={{ textAlign: 'left' }}>Tờ</th>{WALLET_IDS.map((id) => <th key={id} style={{ color: INFO[id].color }}>{INFO[id].name}</th>)}</tr></thead>
      <tbody>{DENOMINATIONS.map((bill) => <tr key={bill} style={{ borderTop: '1px solid hsl(var(--border))' }}>
        <td style={{ textAlign: 'left', padding: '8px 0' }}>{formatDenomination(bill)}</td>
        {WALLET_IDS.map((id) => <td key={id}><input type="checkbox" aria-label={`${INFO[id].name} nhận tờ ${formatDenomination(bill)}`} checked={limits.accept[id].includes(bill)} onChange={() => toggle(id, bill)} style={{ width: 22, height: 22, accentColor: INFO[id].color }} /></td>)}
      </tr>)}</tbody>
    </table>
    <button type="button" className="button" style={{ marginTop: 12 }} onClick={() => onChange(emptySpendingLimits())}>Đặt lại mặc định 50 - 30 - 20</button>
  </div>;
}
