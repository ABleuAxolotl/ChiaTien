import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { HistoryEntry } from '@/lib/persistence';
import { localDateKey } from '@/lib/statistics';

export interface HistoryCalendarDialogProps {
  open: boolean;
  history: HistoryEntry[];
  selectedDate: string | null;
  onClose: () => void;
  onSelect: (day: string | null) => void;
}

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const dateKey = (date: Date) => localDateKey(date);

export function HistoryCalendarDialog({ open, history, selectedDate, onClose, onSelect }: HistoryCalendarDialogProps) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const activity = useMemo(() => {
    const map = new Map<string, Set<HistoryEntry['kind']>>();
    history.forEach((entry) => {
      const date = new Date(entry.timestamp);
      if (Number.isNaN(date.getTime())) return;
      const key = dateKey(date);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)?.add(entry.kind);
    });
    return map;
  }, [history]);
  if (!open) return null;
  const startOffset = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const todayKey = dateKey(new Date());
  const monthLabel = `Tháng ${month.getMonth() + 1}, ${month.getFullYear()}`;
  const cells = [...Array(startOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  const changeMonth = (offset: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  return <div className="feature-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="feature-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-title" data-testid="dialog-history-calendar">
      <div className="feature-dialog-head"><div><h2 id="calendar-title">Lọc lịch sử theo ngày</h2><p>Chọn một ngày để xem các giao dịch trong ngày đó.</p></div><button className="feature-button" onClick={onClose} aria-label="Đóng lịch" data-testid="button-close-calendar"><X size={17} /></button></div>
      <div className="calendar-head">
        <button className="feature-button" onClick={() => changeMonth(-1)} aria-label="Tháng trước" data-testid="button-calendar-previous"><ChevronLeft size={18} /></button>
        <strong data-testid="text-calendar-month">{monthLabel}</strong>
        <button className="feature-button" onClick={() => changeMonth(1)} aria-label="Tháng sau" data-testid="button-calendar-next"><ChevronRight size={18} /></button>
      </div>
      <div className="calendar-grid" role="grid" aria-label={monthLabel}>
        {weekdays.map((day) => <div className="calendar-weekday" role="columnheader" key={day}>{day}</div>)}
        {cells.map((day, index) => {
          if (day === null) return <span key={`blank-${index}`} aria-hidden="true" />;
          const date = new Date(month.getFullYear(), month.getMonth(), day);
          const key = dateKey(date);
          const kinds = activity.get(key);
          const selected = key === selectedDate;
          const label = `${day} tháng ${month.getMonth() + 1}${kinds?.size ? `, ${[...(kinds.has('split') ? ['đã chia'] : []), ...(kinds.has('withdrawal') ? ['rút tiền'] : [])].join(' và ')}` : ', không có giao dịch'}`;
          return <button key={key} className={`calendar-day${key === todayKey ? ' is-today' : ''}${selected ? ' is-selected' : ''}`} role="gridcell" aria-label={label} aria-pressed={selected} onClick={() => { onSelect(selected ? null : key); onClose(); }} data-testid={`button-calendar-day-${key}`}>
            <span>{day}</span><span className="calendar-dots" aria-hidden="true">{kinds?.has('split') && <i className="calendar-dot split" />}{kinds?.has('withdrawal') && <i className="calendar-dot withdrawal" />}</span>
          </button>;
        })}
      </div>
      <div className="calendar-legend"><span><i className="calendar-dot split" /> Đã chia</span><span><i className="calendar-dot withdrawal" /> Rút tiền</span></div>
    </section>
  </div>;
}

export default HistoryCalendarDialog;
