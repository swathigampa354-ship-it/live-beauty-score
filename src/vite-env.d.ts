/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_YOUCAM_API_KEY?: string;
  readonly VITE_YOUCAM_API_SECRET?: string;
  readonly VITE_YOUCAM_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
