import { X } from 'lucide-react';

export type HistoryKindFilter = 'all' | 'split' | 'withdrawal';
export interface HistoryFilterControlsProps {
  kindFilter: HistoryKindFilter;
  selectedDate: string | null;
  onKindFilterChange: (filter: HistoryKindFilter) => void;
  onClearDate: () => void;
}

const dateLabel = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return `Ngày ${day}/${month}`;
};

export function HistoryFilterControls({ kindFilter, selectedDate, onKindFilterChange, onClearDate }: HistoryFilterControlsProps) {
  const options: Array<{ value: HistoryKindFilter; label: string }> = [{ value: 'all', label: 'Tất cả' }, { value: 'split', label: 'Đã chia' }, { value: 'withdrawal', label: 'Rút tiền' }];
  return <div className="statistics-toolbar" data-testid="history-filter-controls">
    <div className="history-filter" role="group" aria-label="Lọc loại giao dịch">{options.map((option) => <button type="button" key={option.value} aria-pressed={kindFilter === option.value} onClick={() => onKindFilterChange(option.value)} data-testid={`button-history-filter-${option.value}`}>{option.label}</button>)}</div>
      <div className="feature-actions">
      {selectedDate && <span className="selected-day-chip" data-testid="chip-selected-history-day">{dateLabel(selectedDate)}<button aria-label="Bỏ lọc ngày" onClick={onClearDate} data-testid="button-clear-selected-day"><X size={16} /></button></span>}
      </div>
  </div>;
}

export default HistoryFilterControls;
