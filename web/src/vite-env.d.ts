interface ImportMetaEnv {
  readonly VITE_USE_EMULATORS?: string;
  readonly VITE_FIREBASE_ENV?: string;
  readonly VITE_APPS_SCRIPT_URL?: string;
  readonly VITE_CALENDAR_SYNC?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
