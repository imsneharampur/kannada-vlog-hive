// In-memory YouTube OAuth token (never written to localStorage/sessionStorage)
let memoryYouTubeToken: string | null = null;

export function setMemoryYouTubeToken(token: string | null) {
  memoryYouTubeToken = token?.trim() || null;
}

export function getMemoryYouTubeToken(): string | null {
  return memoryYouTubeToken;
}

export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryYouTubeToken) {
    headers.set('X-YouTube-Token', memoryYouTubeToken);
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}
