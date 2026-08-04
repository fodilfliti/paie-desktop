/**
 * Local-first sync HTTP client with SHA-256 HMAC request signing.
 * Timestamp window on server: ±30 seconds (replay protection).
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientConfig {
  /** Dynamic API base URL from encrypted local settings. */
  getBaseUrl: () => string | Promise<string>;
  /** Shared APP_SECRET for HMAC (from secure local config / keyring). */
  getAppSecret: () => string | Promise<string>;
  /** Optional bearer / session token after login. */
  getAuthToken?: () => string | null | Promise<string | null>;
  /** Custom desktop User-Agent the server must accept. */
  userAgent?: string;
  fetchImpl?: typeof fetch;
}

export interface SignedRequestInit {
  method?: HttpMethod;
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

const DEFAULT_UA = 'PaieDesktop/1.0 (Tauri; Local-First)';

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return toHex(sig);
}

function buildQuery(query?: SignedRequestInit['query']): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined) continue;
    params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

/**
 * Canonical string for HMAC:
 * `${timestamp}.${method}.${pathWithQuery}.${bodySha256Hex}`
 */
async function bodyHashHex(bodyText: string): Promise<string> {
  const dig = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bodyText));
  return toHex(dig);
}

export class ApiClient {
  constructor(private readonly config: ApiClientConfig) {}

  async request<T = unknown>(init: SignedRequestInit): Promise<T> {
    const fetchImpl = this.config.fetchImpl ?? fetch;
    const base = (await this.config.getBaseUrl()).replace(/\/$/, '');
    const method = (init.method ?? 'GET').toUpperCase() as HttpMethod;
    const pathWithQuery = `${init.path.startsWith('/') ? init.path : `/${init.path}`}${buildQuery(init.query)}`;
    const bodyText =
      init.body === undefined || init.body === null ? '' : JSON.stringify(init.body);

    const timestamp = Date.now().toString();
    const secret = await this.config.getAppSecret();
    const bh = await bodyHashHex(bodyText);
    const canonical = `${timestamp}.${method}.${pathWithQuery}.${bh}`;
    const signature = await hmacSha256Hex(secret, canonical);

    const token = this.config.getAuthToken ? await this.config.getAuthToken() : null;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      // WebView2/browsers often ignore User-Agent; server also accepts X-Paie-Client.
      'User-Agent': this.config.userAgent ?? DEFAULT_UA,
      'X-Paie-Timestamp': timestamp,
      'X-Paie-Signature': signature,
      'X-Paie-Client': 'paie-desktop',
      ...(init.headers ?? {}),
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetchImpl(`${base}${pathWithQuery}`, {
      method,
      headers,
      body: method === 'GET' || method === 'DELETE' ? undefined : bodyText || undefined,
      signal: init.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`API ${method} ${pathWithQuery} → ${res.status}: ${errText}`);
    }

    if (res.status === 204) return undefined as T;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) return (await res.json()) as T;
    return (await res.text()) as T;
  }

  push(batch: unknown) {
    return this.request({ method: 'POST', path: '/api/sync/push', body: batch });
  }

  pull(since: string, query?: { institutionId?: string }) {
    return this.request({
      method: 'GET',
      path: '/api/sync/pull',
      query: { since, institutionId: query?.institutionId },
    });
  }

  uploadMedia(formBody: unknown) {
    return this.request({ method: 'POST', path: '/api/sync/upload-media', body: formBody });
  }

  downloadMedia(fileId: string) {
    return this.request({ method: 'GET', path: `/api/sync/download-media/${fileId}` });
  }

  rehydrate(payload: unknown) {
    return this.request({ method: 'POST', path: '/api/admin/rehydrate', body: payload });
  }

  status(institutionId: string) {
    return this.request({
      method: 'GET',
      path: '/api/sync/status',
      query: { institutionId },
    });
  }

  devices(institutionId: string) {
    return this.request({
      method: 'GET',
      path: '/api/sync/devices',
      query: { institutionId },
    });
  }

  accessCheck(institutionId: string, deviceId: string) {
    return this.request({
      method: 'GET',
      path: '/api/access/check',
      query: { institutionId, deviceId },
    });
  }

  accessBlocks(institutionId: string, includeCleared?: boolean) {
    return this.request({
      method: 'GET',
      path: '/api/access/blocks',
      query: {
        institutionId,
        includeCleared: includeCleared ? '1' : undefined,
      },
    });
  }

  createAccessBlock(body: {
    institutionId: string;
    ip?: string | null;
    deviceId?: string | null;
    reason?: string | null;
    actorUsername?: string | null;
  }) {
    return this.request({ method: 'POST', path: '/api/access/blocks', body });
  }

  clearAccessBlock(id: string, body: { institutionId: string; actorUsername?: string | null }) {
    return this.request({
      method: 'POST',
      path: `/api/access/blocks/${encodeURIComponent(id)}/clear`,
      body,
    });
  }

  setInstitutionLock(body: {
    institutionId: string;
    lockUntil: string;
    reason?: string | null;
    actorUsername?: string | null;
  }) {
    return this.request({ method: 'POST', path: '/api/access/lock', body });
  }

  clearInstitutionLock(body: { institutionId: string; actorUsername?: string | null }) {
    return this.request({ method: 'POST', path: '/api/access/lock/clear', body });
  }
}

/** Factory — wire getBaseUrl/getAppSecret from encrypted SQLite settings later. */
export function createApiClient(config: ApiClientConfig): ApiClient {
  return new ApiClient(config);
}

export default ApiClient;
