type ErrorBody = { error?: { message?: string; fields?: { field: string; message: string }[] } };
export async function api<T>(
  path: string,
  options: RequestInit = {},
  guestKey?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (guestKey) headers.set('X-Guest-Key', guestKey);
  const response = await fetch('/api' + path, { ...options, headers, credentials: 'same-origin' });
  if (!response.ok) {
    let error: ErrorBody = {};
    try {
      error = await response.json();
    } catch {
      /* a network proxy may return HTML */
    }
    const fields = error.error?.fields
      ?.map((f) => (f.field ? f.field + ': ' : '') + f.message)
      .join('; ');
    throw new Error(fields || error.error?.message || 'Request failed. Please try again.');
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}
export const json = (body: unknown, method = 'POST'): RequestInit => ({
  method,
  body: JSON.stringify(body),
});
export const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';
export const guestKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
