import { isValidChannelIdFormat } from './firebaseSync';
import { normalizeGithubRepo } from './githubRelease';

export interface QrPairPayload {
  channelId: string;
  apkRepo?: string;
  accountLabel?: string;
}

export interface QrLinkedSession {
  channelId: string;
  sessionId?: string;
  accountLabel: string;
  apkRepo?: string;
  linkedAt: number;
}

const QR_LOGIN_SESSION_REGEX = /^qrs_[a-zA-Z0-9_-]{20,60}$/;

export function isValidQrLoginSessionId(id: string): boolean {
  return QR_LOGIN_SESSION_REGEX.test(id.trim());
}

export function generateQrLoginSessionId(): string {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(28);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `qrs_${suffix}`;
}

export function buildWebLoginQrUri(sessionId: string): string {
  return `qrbatch://weblogin?s=${encodeURIComponent(sessionId.trim())}`;
}

export function buildQrPairUri(payload: QrPairPayload): string {
  const params = new URLSearchParams();
  params.set('c', payload.channelId.trim());
  const repo = payload.apkRepo ? normalizeGithubRepo(payload.apkRepo) : '';
  if (repo) {
    params.set('r', repo);
  }
  const label = payload.accountLabel?.trim().slice(0, 80);
  if (label) {
    params.set('n', label);
  }
  return `qrbatch://pair?${params.toString()}`;
}

export function parseQrPairPayload(rawInput: string): QrPairPayload | null {
  const text = rawInput.trim();
  if (!text) return null;

  // 1. Direct raw channel ID
  if (isValidChannelIdFormat(text)) {
    return { channelId: text };
  }

  // 2. URI format: qrbatch://pair?c=...&r=...&n=...
  if (text.startsWith('qrbatch://') || text.startsWith('http://') || text.startsWith('https://')) {
    try {
      const normalizedUrl = text.startsWith('qrbatch://')
        ? text.replace('qrbatch://', 'https://qrbatch.local/')
        : text;
      const parsed = new URL(normalizedUrl);
      const c = (parsed.searchParams.get('c') || parsed.searchParams.get('channel') || '').trim();
      if (!isValidChannelIdFormat(c)) return null;
      const r = normalizeGithubRepo(parsed.searchParams.get('r') || '') || undefined;
      const n = (parsed.searchParams.get('n') || '').trim().slice(0, 80) || undefined;
      return { channelId: c, apkRepo: r, accountLabel: n };
    } catch {
      return null;
    }
  }

  // 3. JSON format: {"c": "...", "r": "...", "n": "..."}
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const rawChannel =
        typeof obj.c === 'string'
          ? obj.c
          : typeof obj.channelId === 'string'
            ? obj.channelId
            : typeof obj.syncChannelId === 'string'
              ? obj.syncChannelId
              : '';
      const c = rawChannel.trim();
      if (!isValidChannelIdFormat(c)) return null;
      const rawRepo =
        typeof obj.r === 'string'
          ? obj.r
          : typeof obj.apkRepo === 'string'
            ? obj.apkRepo
            : '';
      const rawName =
        typeof obj.n === 'string'
          ? obj.n
          : typeof obj.accountLabel === 'string'
            ? obj.accountLabel
            : '';
      return {
        channelId: c,
        apkRepo: normalizeGithubRepo(rawRepo) || undefined,
        accountLabel: rawName.trim().slice(0, 80) || undefined,
      };
    } catch {
      return null;
    }
  }

  return null;
}
