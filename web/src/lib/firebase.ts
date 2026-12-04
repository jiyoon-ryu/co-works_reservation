import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

const PROD = {
  apiKey: "AIzaSyAGnd4rPDvFcBd-RNYSPHj7djKndnsR2rM",
  authDomain: "co-works-reservation-system.firebaseapp.com",
  projectId: "co-works-reservation-system",
  storageBucket: "co-works-reservation-system.firebasestorage.app",
  messagingSenderId: "930423603530",
  appId: "1:930423603530:web:035571e20cc0af2c6b41b3",
} as const;

export const usingEmulators = import.meta.env.VITE_USE_EMULATORS === "true";

const app = initializeApp(usingEmulators ? { ...PROD, projectId: "demo-coworks" } : PROD);
export const auth = getAuth(app);
export const db = getFirestore(app);

if (usingEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
