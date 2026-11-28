function truncateStr(val: string, maxLen: number = 400): string {
  if (val.length <= maxLen) return val;
  return `${val.slice(0, maxLen)}...`;
}

function formatErrorMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return truncateStr(err);
  if (err instanceof Error) return truncateStr(err.message);
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const msg =
      obj.errorString ||
      obj.errorException ||
      obj.message ||
      obj.errorCode ||
      JSON.stringify(obj);
    return truncateStr(String(msg));
  }
  return truncateStr(String(err));
}

function safeMeta(meta?: Record<string, unknown>): string {
  if (!meta) return '';
  try {
    const compact: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(meta)) {
      if (val === undefined) continue;
      compact[key] =
        typeof val === 'string' ? truncateStr(val, 400) : val;
    }
    return Object.keys(compact).length > 0 ? ` ${JSON.stringify(compact)}` : '';
  } catch {
    return '';
  }
}

/**
 * Hafif yapılı TV olay kaydı (bellek tutmaz, yalnızca Android logcat'e yazar).
 */
export function logEvent(
  scope: string,
  action: string,
  meta?: Record<string, unknown>
): void {
  console.log(`[PIVOT_EVT] [${scope}] ${action}${safeMeta(meta)}`);
}

/**
 * Hafif yapılı TV hata kaydı (Android logcat ReactNativeJS akışına tek satır düşer).
 */
export function logError(
  scope: string,
  action: string,
  err?: unknown,
  meta?: Record<string, unknown>
): void {
  const errMsg = formatErrorMessage(err);
  const errPart = errMsg ? ` | err=${errMsg}` : '';
  console.error(`[PIVOT_ERR] [${scope}] ${action}${errPart}${safeMeta(meta)}`);
}
