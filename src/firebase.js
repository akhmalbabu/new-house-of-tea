import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Web app config from the Firebase project `new-house-of-tea-data`.
// Firebase web API keys identify the project; Firestore Rules protect the data.
export const firebaseConfig = {
  apiKey: 'AIzaSyBu3k_P4cZDo9PPe6yvX8TIcA62cCRIskU',
  authDomain: 'new-house-of-tea-data.firebaseapp.com',
  projectId: 'new-house-of-tea-data',
  storageBucket: 'new-house-of-tea-data.firebasestorage.app',
  messagingSenderId: '1092042077667',
  appId: '1:1092042077667:web:7591e4f5ea4621ef6e9cd6',
  measurementId: 'G-PVM7CHMHR1',
};

export const ADMIN_EMAIL = 'admin@hft.com';

const REQUIRED_CONFIG_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'];
const missingConfigKeys = REQUIRED_CONFIG_KEYS.filter(
  (key) => !firebaseConfig[key] || String(firebaseConfig[key]).trim() === ''
);

export const isFirebaseConfigured = missingConfigKeys.length === 0;
export const firebaseConfigError = isFirebaseConfigured
  ? ''
  : `Firebase configuration is incomplete. Missing keys: ${missingConfigKeys.join(', ')}.`;

export const firebaseApp = isFirebaseConfigured
  ? (getApps().some((app) => app.name === '[DEFAULT]')
    ? getApp()
    : initializeApp(firebaseConfig))
  : null;

export const auth = firebaseApp ? getAuth(firebaseApp) : null;
export const db = firebaseApp ? getFirestore(firebaseApp) : null;

// Staff accounts are created through a secondary Firebase app so adding a
// cashier does not sign the administrator out of the primary app.
export function getStaffCreatorAuth() {
  if (!firebaseApp) {
    throw new Error(firebaseConfigError || 'Firebase is not configured.');
  }
  const staffApp = getApps().find((app) => app.name === 'staff-account-creator')
    || initializeApp(firebaseConfig, 'staff-account-creator');
  return getAuth(staffApp);
}
