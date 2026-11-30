// In-memory token store: intentionally NOT persisted to localStorage, sessionStorage, or cookies.
// Refreshing the browser clears JS memory and expires the session as required.
let inMemoryToken = null;
let inMemoryCsrfToken = null;
let unauthorizedHandler = null;

export function setInMemoryToken(token) {
  inMemoryToken = token || null;
}

export function getInMemoryToken() {
  return inMemoryToken;
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function ensureCsrfToken() {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  const res = await fetch('/api/auth/csrf-token', {
    method: 'GET',
    credentials: 'include',
  });
  if (res.ok) {
    const data = await res.json();
    inMemoryCsrfToken = data.csrfToken;
  }
  return inMemoryCsrfToken;
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  if (isMutating) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && inMemoryToken) {
    inMemoryToken = null;
    if (unauthorizedHandler) unauthorizedHandler();
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message =
      data?.details?.map((d) => d.message).join(', ') ||
      data?.error ||
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data;
}
