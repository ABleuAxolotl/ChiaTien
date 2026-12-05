import { useRef, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';

export interface BackupControlsProps {
  onExport: () => void;
  onImport: (text: string) => void;
}

export function BackupControls({ onExport, onImport }: BackupControlsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const exportBackup = () => {
    onExport();
  };
  const readFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') onImport(reader.result); };
    reader.onerror = () => onImport('');
    reader.readAsText(file);
    event.target.value = '';
  };
  return <section className="feature-card" aria-labelledby="backup-heading" data-testid="panel-backup-controls">
    <div className="feature-heading"><div><div className="eyebrow">Dữ liệu của bạn</div><h2 id="backup-heading">Sao lưu và khôi phục</h2><p className="feature-muted feature-small">Tạo một bản JSON để giữ lại dữ liệu trên thiết bị khác.</p></div></div>
    <div className="backup-controls" style={{ marginTop: 15 }}>
      <button className="feature-button feature-button-primary" onClick={exportBackup} data-testid="button-export-backup"><Download size={16} /> Xuất bản sao lưu</button>
      <button className="feature-button" onClick={() => fileRef.current?.click()} data-testid="button-import-backup"><Upload size={16} /> Nhập bản sao lưu</button>
      <input className="backup-file-input" ref={fileRef} type="file" accept="application/json,.json" onChange={readFile} aria-label="Chọn tệp JSON để nhập dữ liệu" data-testid="input-import-backup-file" />
    </div>
  </section>;
}

export default BackupControls;
