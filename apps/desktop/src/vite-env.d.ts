/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OJOR_DEPLOY_MODE?: string;
  readonly VITE_OJOR_SYNC_BASE_URL?: string;
  readonly VITE_OJOR_INSTITUTION_ID?: string;
  readonly VITE_OJOR_DEVICE_LABEL?: string;
  readonly VITE_OJOR_HMAC_APP_SECRET?: string;
  readonly VITE_OJOR_E2EE_MASTER_KEY_HEX?: string;
  readonly VITE_OJOR_HIDDEN_ADMIN_USERNAME?: string;
  readonly VITE_OJOR_HIDDEN_ADMIN_PASSWORD?: string;
  readonly VITE_OJOR_SYNC_AUTO?: string;
  readonly VITE_OJOR_ALLOW_MODE_OVERRIDE_IN_UI?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.sql?raw' {
  const content: string;
  export default content;
}

declare module '*.wasm?url' {
  const url: string;
  export default url;
}

declare module '*.svg' {
  const src: string;
  export default src;
}
