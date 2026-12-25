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

// 운영과 데이터가 나뉜 테스트 사이트(https://coworks-test.web.app)용 프로젝트.
const TEST = {
  apiKey: "AIzaSyCDVvGr8vJePerdMvC5vwnWjSLKhC_KVnw",
  authDomain: "coworks-test.firebaseapp.com",
  projectId: "coworks-test",
  storageBucket: "coworks-test.firebasestorage.app",
  messagingSenderId: "1076433447554",
  appId: "1:1076433447554:web:4220f1c9a894713c08e29b",
} as const;

export const usingEmulators = import.meta.env.VITE_USE_EMULATORS === "true";
const live = import.meta.env.VITE_FIREBASE_ENV === "test" ? TEST : PROD;

const app = initializeApp(usingEmulators ? { ...PROD, projectId: "demo-coworks" } : live);
export const auth = getAuth(app);
export const db = getFirestore(app);

if (usingEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
