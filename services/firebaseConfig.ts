import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

// Prefer environment variables for sensitive configuration. Vite exposes variables
// prefixed with VITE_ to the client. The existing hardcoded values are used as
// an explicit fallback so the app continues to work but it's recommended to set
// real values via environment during deployment.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBfTXs893OeedsTqNZXKysClCU6CwH9glQ',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'guardianlinkv2.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'guardianlinkv2',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'guardianlinkv2.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '690568099144',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:690568099144:web:a4bcc1a82efa10ef4f2f7d',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-85B6GKT2TN'
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);