/**
 * Cross-browser compatibility helpers for legacy and modern browsers alike
 * (Safari 11+, Chrome 55+, Windows 7 Chrome 109, Firefox 55+, Edge, old WebViews).
 */

const memoryStorage = new Map<string, string>();

export function safeStorageGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback to in-memory storage in restricted / private modes
  }
  return memoryStorage.has(key) ? memoryStorage.get(key) ?? null : null;
}

export function safeStorageSet(key: string, value: string): void {
  memoryStorage.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore quota / private browsing errors
  }
}

export function safeStorageRemove(key: string): void {
  memoryStorage.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Copies text to clipboard using navigator.clipboard when available,
 * with a reliable hidden textarea + document.execCommand('copy') fallback
 * for older browsers, iOS Safari, and non-HTTPS contexts.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand copy
    }
  }

  if (typeof document === 'undefined') return false;

  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    textarea.focus();
    textarea.select();
    if (typeof textarea.setSelectionRange === 'function') {
      textarea.setSelectionRange(0, text.length);
    }

    const copied =
      typeof document.execCommand === 'function' && document.execCommand('copy');
    return Boolean(copied);
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

/**
 * Reads a File/Blob into an ArrayBuffer safely across all browsers,
 * falling back to FileReader on Safari < 14 and Chrome < 76.
 */
export function readFileAsArrayBuffer(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }

  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc dữ liệu tệp trên trình duyệt này.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Lỗi đọc tệp từ bộ nhớ thiết bị.'));
    };
    reader.readAsArrayBuffer(file);
  });
}
