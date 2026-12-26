import { isValidChannelIdFormat } from './firebaseSync';
import { normalizeGithubRepo } from './githubRelease';

export interface QrPairPayload {
  channelId: string;
  apkRepo?: string;
  accountLabel?: string;
  ownerSecret?: string;
}

export interface SessionJoinQrPayload {
  channelId: string;
  sessionId?: string;
  sessionName?: string;
  ownerName?: string;
  apkRepo?: string;
}

export interface QrLinkedSession {
  channelId: string;
  sessionId?: string;
  ownerSecret?: string;
  accountLabel: string;
  apkRepo?: string;
  linkedAt: number;
}

const QR_LOGIN_SESSION_REGEX = /^qrs_[a-zA-Z0-9_-]{20,60}$/;
const OWNER_SECRET_REGEX = /^own_[a-zA-Z0-9_-]{24,60}$/;
const CHECK_SESSION_ID_REGEX = /^chk_[a-zA-Z0-9_-]{18,48}$/;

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

export function buildSessionJoinQrUri(payload: SessionJoinQrPayload): string {
  const params = new URLSearchParams();
  params.set('c', payload.channelId.trim());
  const sessionId = payload.sessionId?.trim();
  if (sessionId && CHECK_SESSION_ID_REGEX.test(sessionId)) {
    params.set('sid', sessionId);
  }
  const sessionName = payload.sessionName?.trim().slice(0, 60);
  if (sessionName) {
    params.set('s', sessionName);
  }
  const ownerName = payload.ownerName?.trim().slice(0, 60);
  if (ownerName) {
    params.set('o', ownerName);
  }
  const repo = payload.apkRepo ? normalizeGithubRepo(payload.apkRepo) : '';
  if (repo) {
    params.set('r', repo);
  }
  return `qrbatch://join?${params.toString()}`;
}

export function parseSessionJoinQrPayload(
  rawInput: string
): SessionJoinQrPayload | null {
  const text = rawInput.trim();
  if (!text) return null;
  if (!text.toLowerCase().startsWith('qrbatch://join')) return null;
  try {
    const normalizedUrl = text.replace(/^qrbatch:\/\//i, 'https://qrbatch.local/');
    const parsed = new URL(normalizedUrl);
    const c = (parsed.searchParams.get('c') || parsed.searchParams.get('channel') || '').trim();
    if (!isValidChannelIdFormat(c)) return null;
    const rawSid = (parsed.searchParams.get('sid') || '').trim();
    const sid = CHECK_SESSION_ID_REGEX.test(rawSid) ? rawSid : undefined;
    const s = (parsed.searchParams.get('s') || '').trim().slice(0, 60) || undefined;
    const o = (parsed.searchParams.get('o') || '').trim().slice(0, 60) || undefined;
    const r = normalizeGithubRepo(parsed.searchParams.get('r') || '') || undefined;
    return { channelId: c, sessionId: sid, sessionName: s, ownerName: o, apkRepo: r };
  } catch {
    return null;
  }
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
  const secret = payload.ownerSecret?.trim();
  if (secret && OWNER_SECRET_REGEX.test(secret)) {
    params.set('k', secret);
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

  // 2. URI format: qrbatch://pair?c=...&r=...&n=...&k=...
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
      const rawK = (parsed.searchParams.get('k') || '').trim();
      const k = OWNER_SECRET_REGEX.test(rawK) ? rawK : undefined;
      return { channelId: c, apkRepo: r, accountLabel: n, ownerSecret: k };
    } catch {
      return null;
    }
  }

  // 3. JSON format: {"c": "...", "r": "...", "n": "...", "k": "..."}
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
      const rawSecret =
        typeof obj.k === 'string'
          ? obj.k
          : typeof obj.ownerSecret === 'string'
            ? obj.ownerSecret
            : '';
      return {
        channelId: c,
        apkRepo: normalizeGithubRepo(rawRepo) || undefined,
        accountLabel: rawName.trim().slice(0, 80) || undefined,
        ownerSecret: OWNER_SECRET_REGEX.test(rawSecret.trim())
          ? rawSecret.trim()
          : undefined,
      };
    } catch {
      return null;
    }
  }

  return null;
}
