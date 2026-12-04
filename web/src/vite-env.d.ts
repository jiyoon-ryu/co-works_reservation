interface ImportMetaEnv {
  readonly VITE_USE_EMULATORS?: string;
  readonly VITE_EMAIL_WEBAPP_URL?: string;
  readonly VITE_EMAIL_SECRET?: string;
  readonly VITE_CALENDAR_SYNC?: string;
  readonly VITE_CALENDAR_WEBAPP_URL?: string;
  readonly VITE_CALENDAR_SECRET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
