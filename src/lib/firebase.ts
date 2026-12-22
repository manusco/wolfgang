import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore, initializeFirestore } from 'firebase/firestore';
import { getAnalytics, Analytics } from 'firebase/analytics';

const emulatorMode = import.meta.env.MODE === 'emulator';
const firebaseConfig = emulatorMode ? { projectId: 'demo-wolfgang', apiKey: 'demo-wolfgang', appId: '1:123:web:demo' } : {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

console.log('[Firebase] Initializing app...', {
    hasApiKey: !!firebaseConfig.apiKey,
    projectId: firebaseConfig.projectId
});

const app = initializeApp(firebaseConfig);
// The emulator's local WebChannel can stall with WebKit browser automation.
// Force polling only for this isolated build; production keeps the existing SDK defaults.
export const db = emulatorMode
    ? initializeFirestore(app, { experimentalForceLongPolling: true })
    : getFirestore(app);

// A separate local build uses a synthetic project and loopback only.
if (emulatorMode) {
    const port = Number(import.meta.env.VITE_FIRESTORE_EMULATOR_PORT ?? '8187');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid Firestore emulator port');
    connectFirestoreEmulator(db, '127.0.0.1', port);
}

// Analytics is OFF by default for GDPR reasons (no consent gate exists in this
// party game). Set VITE_ENABLE_ANALYTICS="true" at build time to opt in.
const analyticsEnabled = !emulatorMode && import.meta.env.VITE_ENABLE_ANALYTICS === 'true';
let analyticsInstance: Analytics | null = null;

if (analyticsEnabled) {
    try {
        analyticsInstance = getAnalytics(app);
        console.log('[Firebase] Analytics initialized successfully');
    } catch (error) {
        console.warn('[Firebase] Analytics initialization failed (non-critical):', error);
    }
}

export const analytics = analyticsInstance;
