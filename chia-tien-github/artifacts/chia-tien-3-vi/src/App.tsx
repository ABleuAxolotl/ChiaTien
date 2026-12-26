import { useEffect, useState } from 'react';
import AppScreen from '@/components/AppScreen';
import { cloudEnabled, signIn, watchSession, type CloudSession } from '@/lib/cloud';

function CloudApp() {
  const [session, setSession] = useState<CloudSession | null>();
  const [error, setError] = useState('');

  useEffect(
    () => watchSession(setSession, () => setError('Không tải được dữ liệu. Kiểm tra mạng rồi tải lại trang.')),
    [],
  );

  if (session) return <AppScreen key={session.email} cloud={session} />;

  return (
    <main className="app-shell">
      <div className="page-wrap">
        <section className="surface input-panel">
          <h1>Chia tiền 3 ví</h1>
          <p>{error || (session === undefined ? 'Đang tải…' : 'Đăng nhập để dùng cùng dữ liệu trên mọi thiết bị.')}</p>
          {session === null && !error && (
            <button
              className="button button-primary"
              onClick={() => signIn().catch(() => setError('Đăng nhập chưa thành công. Tải lại trang để thử lại.'))}
            >
              Đăng nhập bằng Google
            </button>
          )}
        </section>
      </div>
    </main>
  );
}

function App() {
  return cloudEnabled ? <CloudApp /> : <AppScreen />;
}

export default App;
