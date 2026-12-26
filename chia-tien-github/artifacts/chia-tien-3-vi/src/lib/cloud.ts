import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, onSnapshot, setDoc } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';
import { normalizeAppData, readAppData, STORAGE_KEY, type AppData } from './persistence';

export interface CloudSession {
  email: string;
  initial: AppData;
  save: (data: AppData) => Promise<void>;
  subscribe: (onData: (data: AppData) => void) => () => void;
  signOut: () => void;
}

export const cloudEnabled = Boolean(firebaseConfig.apiKey);
const app = cloudEnabled ? initializeApp(firebaseConfig) : null;

export const signIn = () => signInWithPopup(getAuth(app!), new GoogleAuthProvider());

const decode = (raw: string) => normalizeAppData(JSON.parse(raw));

async function openSession(uid: string, email: string): Promise<CloudSession> {
  const ref = doc(getFirestore(app!), 'users', uid);
  // Đọc từ máy chủ để không ghi đè dữ liệu khi đang mất mạng.
  const snapshot = await getDocFromServer(ref);
  let last = '';
  let initial: AppData;

  if (snapshot.exists()) {
    initial = decode(snapshot.data().json);
    last = JSON.stringify(initial);
  } else {
    // Lần đầu đăng nhập: chuyển dữ liệu đang có trên trình duyệt này lên tài khoản.
    initial = readAppData();
    last = JSON.stringify(initial);
    await setDoc(ref, { json: last });
    localStorage.removeItem(STORAGE_KEY);
  }

  return {
    email,
    initial,
    save: async (data) => {
      const json = JSON.stringify(data);
      if (json === last) return;
      last = json;
      await setDoc(ref, { json });
    },
    subscribe: (onData) =>
      onSnapshot(ref, (next) => {
        if (next.metadata.hasPendingWrites || next.metadata.fromCache || !next.exists()) return;
        const data = decode(next.data().json);
        const json = JSON.stringify(data);
        if (json === last) return;
        last = json;
        onData(data);
      }),
    signOut: () => void signOut(getAuth(app!)),
  };
}

export function watchSession(
  onChange: (session: CloudSession | null) => void,
  onError: () => void,
) {
  return onAuthStateChanged(getAuth(app!), (user) => {
    if (!user) return onChange(null);
    openSession(user.uid, user.email ?? '').then(onChange, onError);
  });
}
