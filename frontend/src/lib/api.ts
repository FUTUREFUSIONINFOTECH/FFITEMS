const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

let memoryToken: string | null = null;

// Authentication
export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

// Backend URL helper
export function getApiUrl(url: string): string {
  if (!url) return '';

  // Preserve absolute URLs
  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  const path = url.startsWith('/') ? url : `/${url}`;

  return `${API_BASE_URL}${path}`;
}

// Image URL helper
export function getImageUrl(url?: string | null): string {
  if (!url) return '';

  if (/^(data:|blob:)/i.test(url)) {
    return url;
  }

  return getApiUrl(url);
}

// Generic API request
export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});

  if (
    !headers.has('Content-Type') &&
    options.body &&
    typeof options.body === 'string'
  ) {
    headers.set('Content-Type', 'application/json');
  }

  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(getApiUrl(url), {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let message = `Request failed (${res.status})`;

    if (contentType.includes('application/json')) {
      const errBody = (await res.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;

      if (errBody?.error || errBody?.message) {
        message = errBody.error || errBody.message || message;
      }
    } else {
      message = `${message}: ${res.statusText}`;
    }

    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }

  return {} as T;
}

// Protected file download
export async function downloadProtectedFile(
  fileId: string,
  originalName: string
) {
  const headers = new Headers();

  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const downloadUrl = getApiUrl(
    `/api/files/${encodeURIComponent(fileId)}/download`
  );

  const res = await fetch(downloadUrl, { headers });

  if (!res.ok) {
    throw new Error(
      `Unable to download file (${res.status})`
    );
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = originalName;

  document.body.appendChild(a);
  a.click();
  a.remove();

  // Allow browser to start the download before revoking
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 1000);
}

// File reader
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file'));
      }
    };

    reader.onerror = () => reject(
      new Error('File read error')
    );

    reader.readAsDataURL(file);
  });
}

// Currency formatter
export function formatCurrency(
  amount: number,
  symbol = '₹'
): string {
  return `${symbol}${Number(amount || 0).toLocaleString('en-IN')}`;
}

// Date formatter
export function formatDateTime(iso?: string): string {
  if (!iso) return '—';

  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return iso;

  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Duration formatter
export function formatMinutes(minutes?: number): string {
  if (minutes === undefined || minutes === null) {
    return '—';
  }

  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;

  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}
