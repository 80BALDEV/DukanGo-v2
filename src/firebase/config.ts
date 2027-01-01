import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
const firebaseConfig = {
  apiKey: 'AIzaSyA_l3LQrsunzfnhxfz4d56ZtbQ31Gn03zI',
  authDomain: 'dukango-rewari-app-ff233.firebaseapp.com',
  projectId: 'dukango-rewari-app-ff233',
  storageBucket: 'dukango-rewari-app-ff233.firebasestorage.app',
  messagingSenderId: '885663721784',
  appId: '1:885663721784:web:e5b0e80018a36d238879cd',
  measurementId: 'G-K7EZEJHM4V',
};

const app = initializeApp(firebaseConfig);

function isEmbeddedPreviewFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('embed') === '1';
  } catch {
    return false;
  }
}

function createDb(): Firestore {
  try {
    if (isEmbeddedPreviewFrame()) {
      return initializeFirestore(app, {
        localCache: memoryLocalCache(),
      });
    }
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = createDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'gamingdev80@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let systemErrorReporter: ((info: FirestoreErrorInfo) => void) | null = null;

export function registerSystemErrorReporter(
  reporter: (info: FirestoreErrorInfo) => void
): void {
  systemErrorReporter = reporter;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error(
    'Firestore Error:',
    JSON.stringify({
      error: errInfo.error,
      operationType: errInfo.operationType,
      path: errInfo.path,
      userId: errInfo.authInfo.userId || null,
    })
  );
  try {
    if (systemErrorReporter && !(path && path.startsWith('system_errors'))) {
      systemErrorReporter(errInfo);
    }
  } catch {
    // Never mask original Firestore error
  }
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
