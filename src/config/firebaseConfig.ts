import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth, signInAnonymously } from 'firebase/auth';
import { Database, getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyBz2-BOmQDq4xY2OOf1gLQvExzvobGXmxU',
  authDomain: 'pivot-watch-party.firebaseapp.com',
  databaseURL:
    'https://pivot-watch-party-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'pivot-watch-party',
  storageBucket: 'pivot-watch-party.firebasestorage.app',
  messagingSenderId: '860001051587',
  appId: '1:860001051587:web:45be6962961ddf1916d376',
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Database | null = null;
let authPromise: Promise<string> | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
  return cachedApp;
}

export function getWatchPartyAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
}

export function getWatchPartyDb(): Database {
  if (cachedDb) return cachedDb;
  cachedDb = getDatabase(getFirebaseApp());
  return cachedDb;
}

/**
 * Cihaz icin sessiz anonim Google kimligi (uid) saglar.
 */
export async function ensureWatchPartyAuth(): Promise<string> {
  const auth = getWatchPartyAuth();
  if (auth.currentUser?.uid) {
    return auth.currentUser.uid;
  }

  if (!authPromise) {
    authPromise = signInAnonymously(auth)
      .then((cred) => {
        if (!cred.user?.uid) {
          throw new Error('Anonim kimlik oluşturulamadı.');
        }
        return cred.user.uid;
      })
      .finally(() => {
        authPromise = null;
      });
  }

  return authPromise;
}
