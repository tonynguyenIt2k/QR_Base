import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AutoClickProfile,
  ErrorCorrectionLevel,
  ProductItem,
  QrFormatMode,
  RunnerConfig,
  TapPoint,
} from '../types';

export interface WorkspaceSnapshot {
  syncChannelId: string;
  apkRepo?: string;
  ownerSecret?: string;
  items: ProductItem[];
  runnerConfig: RunnerConfig;
  autoClickProfile: AutoClickProfile;
  updatedAtMs: number | null;
}

export interface SyncChannelInput {
  intervalMs: number;
  totalClicks: number;
  startDelayMs: number;
  offsetAfterQrMs: number;
  randomJitterPx: number;
  screenWidth: number;
  screenHeight: number;
  productCount: number;
  rowStep: number;
  qtyStep: number;
  repeatByQuantity: boolean;
  points: TapPoint[];
  apkRepo?: string;
  apkVersionName?: string;
  apkVersionCode?: number;
  apkDownloadUrl?: string;
  items?: ProductItem[];
  runnerConfig?: RunnerConfig;
  autoClickProfile?: AutoClickProfile;
}

const CHANNEL_ALPHABET =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function generateSyncChannelId(): string {
  const bytes = new Uint8Array(20);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += CHANNEL_ALPHABET[bytes[i] % CHANNEL_ALPHABET.length];
  }
  return `qrb_${suffix}`;
}

export function isValidChannelIdFormat(id: string): boolean {
  return /^[a-zA-Z0-9_-]{16,64}$/.test(id);
}

export function isValidOwnerSecretFormat(secret: string): boolean {
  return /^own_[a-zA-Z0-9_-]{24,60}$/.test(secret);
}

export function isValidCheckSessionIdFormat(id: string): boolean {
  return /^chk_[a-zA-Z0-9_-]{18,48}$/.test(id);
}

export function generateOwnerSecret(): string {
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
    suffix += CHANNEL_ALPHABET[bytes[i] % CHANNEL_ALPHABET.length];
  }
  return `own_${suffix}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computeCheckSessionEndProof(
  ownerSecret: string,
  sessionId: string
): Promise<string> {
  return sha256Hex(`${ownerSecret}:${sessionId}`);
}

export async function computeCheckSessionEndKeyHash(
  ownerSecret: string,
  sessionId: string
): Promise<string> {
  const proof = await computeCheckSessionEndProof(ownerSecret, sessionId);
  return sha256Hex(proof);
}

function clampInt(
  val: number,
  min: number,
  max: number,
  fallback: number
): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function clampNum(
  val: number,
  min: number,
  max: number,
  fallback: number
): number {
  if (!Number.isFinite(val)) return fallback;
  const clamped = Math.min(max, Math.max(min, val));
  return Math.round(clamped * 10) / 10;
}

function sanitizeSafeId(raw: string, fallback: string, maxLen = 64): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeApkRepo(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9_.\-/]/g, '').slice(0, 120);
}

function sanitizeVersionName(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 32);
}

function sanitizeHttpsUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().slice(0, 500);
  return /^https:\/\/.+$/.test(trimmed) ? trimmed : '';
}

export function sanitizeTapPoints(points: TapPoint[]): TapPoint[] {
  const safeList = (
    points.length > 0
      ? points
      : [
          {
            id: 'tap-default-1',
            label: 'Nút Xác nhận',
            xPercent: 50,
            yPercent: 86,
            holdMs: 60,
            afterDelayMs: 0,
          },
        ]
  ).slice(0, 20);

  return safeList.map((pt, idx) => ({
    id: sanitizeSafeId(pt.id || `tap-${idx + 1}`, `tap-${idx + 1}`, 64),
    label: (pt.label?.trim() || `Điểm ${idx + 1}`).slice(0, 80),
    xPercent: clampNum(pt.xPercent, 0, 100, 50),
    yPercent: clampNum(pt.yPercent, 0, 100, 86),
    holdMs: clampInt(pt.holdMs, 25, 5000, 60),
    afterDelayMs: clampInt(pt.afterDelayMs, 0, 10000, 0),
  }));
}

const MAX_SYNC_PRODUCT_ITEMS = 5000;
const MAX_SYNC_ITEMS_WIRE_BYTES = 850_000;

function estimateUtf8Bytes(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else bytes += 3;
  }
  return bytes;
}

export function sanitizeProductItems(items: ProductItem[]): ProductItem[] {
  const result: ProductItem[] = [];
  let estimatedBytes = 0;

  for (let idx = 0; idx < items.length && result.length < MAX_SYNC_PRODUCT_ITEMS; idx += 1) {
    const item = items[idx];
    const trimmedCode = item.code.trim().slice(0, 200);
    if (!trimmedCode) continue;

    const clean: ProductItem = {
      id: sanitizeSafeId(item.id || `item-${idx + 1}`, `item-${idx + 1}`, 64),
      code: trimmedCode,
      quantity: clampInt(
        typeof item.quantity === 'number' ? Math.abs(item.quantity) : item.quantity,
        1,
        100000,
        1
      ),
    };
    const trimmedName = item.name?.trim().slice(0, 200);
    if (trimmedName) {
      clean.name = trimmedName;
    }

    // Conservative Firestore wire-size estimate (field names + map overhead ~80 bytes)
    const itemWireBytes =
      80 +
      estimateUtf8Bytes(clean.id) +
      estimateUtf8Bytes(clean.code) +
      (clean.name ? estimateUtf8Bytes(clean.name) : 0);

    if (estimatedBytes + itemWireBytes > MAX_SYNC_ITEMS_WIRE_BYTES && result.length > 0) {
      break;
    }

    estimatedBytes += itemWireBytes;
    result.push(clean);
  }

  return result;
}

const VALID_FORMAT_MODES: QrFormatMode[] = [
  'code_only',
  'code_qty',
  'code_seq',
];
const VALID_ECL: ErrorCorrectionLevel[] = ['L', 'M', 'Q', 'H'];

export function sanitizeRunnerConfig(cfg: RunnerConfig): RunnerConfig {
  const formatMode: QrFormatMode = VALID_FORMAT_MODES.includes(cfg.formatMode)
    ? cfg.formatMode
    : 'code_only';
  const errorCorrection: ErrorCorrectionLevel = VALID_ECL.includes(
    cfg.errorCorrection
  )
    ? cfg.errorCorrection
    : 'M';

  return {
    intervalMs: clampInt(cfg.intervalMs, 200, 60000, 1200),
    rowStep: clampInt(cfg.rowStep, 1, 100, 1),
    repeatByQuantity: Boolean(cfg.repeatByQuantity),
    qtyStep: clampInt(cfg.qtyStep, 1, 1000, 1),
    blankFlashMs: clampInt(cfg.blankFlashMs, 0, 5000, 150),
    formatMode,
    delimiter: (cfg.delimiter ?? '|').slice(0, 8),
    loop: Boolean(cfg.loop),
    beepEnabled: Boolean(cfg.beepEnabled),
    qrSize: clampInt(cfg.qrSize, 120, 600, 250),
    errorCorrection,
  };
}

export function sanitizeAutoClickProfile(
  prof: AutoClickProfile
): AutoClickProfile {
  return {
    screenWidth: clampInt(prof.screenWidth, 320, 4096, 1080),
    screenHeight: clampInt(prof.screenHeight, 480, 4096, 2400),
    syncWithQr: Boolean(prof.syncWithQr),
    customIntervalMs: clampInt(prof.customIntervalMs, 200, 60000, 1200),
    customTotalClicks: clampInt(prof.customTotalClicks, 1, 100000, 15),
    startDelayMs: clampInt(prof.startDelayMs, 0, 60000, 3000),
    offsetAfterQrMs: clampInt(prof.offsetAfterQrMs, 0, 10000, 250),
    randomJitterPx: clampInt(prof.randomJitterPx, 0, 50, 3),
    points: sanitizeTapPoints(prof.points),
  };
}

export const CHANNEL_OWNER_MISMATCH_CODE = 'CHANNEL_OWNER_MISMATCH';
export const QR_SESSION_INVALID_CODE = 'QR_SESSION_INVALID';

const knownWorkspaceDocs = new Set<string>();
const knownChannelDocs = new Set<string>();
const verifiedQrSessions = new Map<string, string>();

function parseWorkspaceDoc(raw: Record<string, unknown>): WorkspaceSnapshot {
  const updatedAtTs =
    raw.updatedAt instanceof Timestamp ? raw.updatedAt : null;
  const syncChannelId =
    typeof raw.syncChannelId === 'string' &&
    isValidChannelIdFormat(raw.syncChannelId)
      ? raw.syncChannelId
      : generateSyncChannelId();

  return {
    syncChannelId,
    apkRepo:
      typeof raw.apkRepo === 'string'
        ? sanitizeApkRepo(raw.apkRepo)
        : undefined,
    ownerSecret:
      typeof raw.ownerSecret === 'string' &&
      isValidOwnerSecretFormat(raw.ownerSecret.trim())
        ? raw.ownerSecret.trim()
        : undefined,
    items: Array.isArray(raw.items)
      ? sanitizeProductItems(raw.items as ProductItem[])
      : [],
    runnerConfig: sanitizeRunnerConfig(
      (raw.runnerConfig ?? {}) as RunnerConfig
    ),
    autoClickProfile: sanitizeAutoClickProfile(
      (raw.autoClickProfile ?? { points: [] }) as AutoClickProfile
    ),
    updatedAtMs: updatedAtTs ? updatedAtTs.toMillis() : Date.now(),
  };
}

export async function fetchUserWorkspaceAuthoritative(
  uid: string
): Promise<WorkspaceSnapshot | null> {
  const path = `workspaces/${uid}`;
  const ref = doc(db, 'workspaces', uid);
  try {
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) {
      knownWorkspaceDocs.delete(uid);
      return null;
    }
    knownWorkspaceDocs.add(uid);
    return parseWorkspaceDoc(snap.data() as Record<string, unknown>);
  } catch (serverErr) {
    const msg =
      serverErr instanceof Error ? serverErr.message.toLowerCase() : '';
    const isOffline =
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('network');
    if (isOffline) {
      try {
        const fallbackSnap = await getDoc(ref);
        if (!fallbackSnap.exists()) {
          knownWorkspaceDocs.delete(uid);
          return null;
        }
        knownWorkspaceDocs.add(uid);
        return parseWorkspaceDoc(
          fallbackSnap.data() as Record<string, unknown>
        );
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.GET, path);
      }
    }
    handleFirestoreError(serverErr, OperationType.GET, path);
  }
}

export function subscribeUserWorkspace(
  uid: string,
  onSnapshotData: (data: WorkspaceSnapshot | null, fromCache: boolean) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  const path = `workspaces/${uid}`;
  const ref = doc(db, 'workspaces', uid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        if (!snap.metadata.fromCache) {
          knownWorkspaceDocs.delete(uid);
        }
        onSnapshotData(null, snap.metadata.fromCache);
        return;
      }
      knownWorkspaceDocs.add(uid);
      onSnapshotData(
        parseWorkspaceDoc(snap.data() as Record<string, unknown>),
        snap.metadata.fromCache
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export async function saveUserWorkspace(
  uid: string,
  data: {
    syncChannelId: string;
    apkRepo?: string;
    ownerSecret?: string;
    items: ProductItem[];
    runnerConfig: RunnerConfig;
    autoClickProfile: AutoClickProfile;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }

  const path = `workspaces/${uid}`;
  const ref = doc(db, 'workspaces', uid);
  const safeChannelId = isValidChannelIdFormat(data.syncChannelId)
    ? data.syncChannelId
    : generateSyncChannelId();

  const body: Record<string, unknown> = {
    syncChannelId: safeChannelId,
    apkRepo: sanitizeApkRepo(data.apkRepo),
    items: sanitizeProductItems(data.items),
    runnerConfig: sanitizeRunnerConfig(data.runnerConfig),
    autoClickProfile: sanitizeAutoClickProfile(data.autoClickProfile),
    updatedAt: serverTimestamp(),
  };
  if (data.ownerSecret && isValidOwnerSecretFormat(data.ownerSecret.trim())) {
    body.ownerSecret = data.ownerSecret.trim();
  }

  let docExists = knownWorkspaceDocs.has(uid);
  if (!docExists) {
    try {
      const existing = await getDoc(ref);
      docExists = existing.exists();
      if (docExists) knownWorkspaceDocs.add(uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }

  if (docExists) {
    try {
      await updateDoc(ref, body);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerId: uid,
        ...body,
        createdAt: serverTimestamp(),
      });
      knownWorkspaceDocs.add(uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function publishSyncChannel(
  uid: string,
  channelId: string,
  input: SyncChannelInput
): Promise<void> {
  if (!isValidChannelIdFormat(channelId)) {
    throw new Error('Mã kênh đồng bộ không hợp lệ.');
  }
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }

  const path = `syncChannels/${channelId}`;
  const ref = doc(db, 'syncChannels', channelId);

  const operationalBody: Record<string, unknown> = {
    intervalMs: clampInt(input.intervalMs, 200, 60000, 1200),
    totalClicks: clampInt(input.totalClicks, 1, 100000, 1),
    startDelayMs: clampInt(input.startDelayMs, 0, 60000, 3000),
    offsetAfterQrMs: clampInt(input.offsetAfterQrMs, 0, 10000, 250),
    randomJitterPx: clampInt(input.randomJitterPx, 0, 50, 3),
    screenWidth: clampInt(input.screenWidth, 320, 4096, 1080),
    screenHeight: clampInt(input.screenHeight, 480, 4096, 2400),
    productCount: clampInt(input.productCount, 0, 5000, 0),
    rowStep: clampInt(input.rowStep, 1, 100, 1),
    qtyStep: clampInt(input.qtyStep, 1, 1000, 1),
    repeatByQuantity: Boolean(input.repeatByQuantity),
    points: sanitizeTapPoints(input.points),
    apkRepo: sanitizeApkRepo(input.apkRepo),
    apkVersionName: sanitizeVersionName(input.apkVersionName),
    apkVersionCode: clampInt(input.apkVersionCode ?? 0, 0, 100000, 0),
    apkDownloadUrl: sanitizeHttpsUrl(input.apkDownloadUrl),
    updatedAt: serverTimestamp(),
  };

  if (Array.isArray(input.items)) {
    operationalBody.items = sanitizeProductItems(input.items);
  }
  if (input.runnerConfig) {
    operationalBody.runnerConfig = sanitizeRunnerConfig(input.runnerConfig);
  }
  if (input.autoClickProfile) {
    operationalBody.autoClickProfile = sanitizeAutoClickProfile(
      input.autoClickProfile
    );
  }

  let docExists = knownChannelDocs.has(channelId);
  if (!docExists) {
    try {
      const existing = await getDoc(ref);
      docExists = existing.exists();
      if (docExists) {
        const existingOwner = existing.data()?.ownerId;
        if (typeof existingOwner === 'string' && existingOwner !== uid) {
          throw new Error(CHANNEL_OWNER_MISMATCH_CODE);
        }
        knownChannelDocs.add(channelId);
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === CHANNEL_OWNER_MISMATCH_CODE
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }

  if (docExists) {
    try {
      await updateDoc(ref, operationalBody);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerId: uid,
        ...operationalBody,
        createdAt: serverTimestamp(),
      });
      knownChannelDocs.add(channelId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function updateSyncChannelViaQrSession(
  channelId: string,
  sessionId: string,
  input: SyncChannelInput
): Promise<void> {
  if (!isValidChannelIdFormat(channelId)) {
    throw new Error('Mã kênh đồng bộ không hợp lệ.');
  }
  const cleanSessionId = sessionId.trim();
  if (!/^qrs_[a-zA-Z0-9_-]{20,60}$/.test(cleanSessionId)) {
    throw new Error(QR_SESSION_INVALID_CODE);
  }

  if (verifiedQrSessions.get(cleanSessionId) !== channelId) {
    const sessionRef = doc(db, 'qrLoginSessions', cleanSessionId);
    try {
      const sessionSnap = await getDocFromServer(sessionRef);
      const raw = sessionSnap.exists()
        ? (sessionSnap.data() as Record<string, unknown>)
        : null;
      const approvedChannel =
        raw && typeof raw.channelId === 'string' ? raw.channelId.trim() : '';
      const approvedStatus =
        raw && typeof raw.status === 'string' ? raw.status : '';
      if (approvedStatus !== 'approved' || approvedChannel !== channelId) {
        verifiedQrSessions.delete(cleanSessionId);
        throw new Error(QR_SESSION_INVALID_CODE);
      }
      verifiedQrSessions.set(cleanSessionId, channelId);
    } catch (err) {
      if (err instanceof Error && err.message === QR_SESSION_INVALID_CODE) {
        throw err;
      }
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (
        !msg.includes('offline') &&
        !msg.includes('unavailable') &&
        !msg.includes('network')
      ) {
        verifiedQrSessions.delete(cleanSessionId);
        throw new Error(QR_SESSION_INVALID_CODE);
      }
    }
  }

  const path = `syncChannels/${channelId}`;
  const ref = doc(db, 'syncChannels', channelId);

  const qrUpdateBody: Record<string, unknown> = {
    intervalMs: clampInt(input.intervalMs, 200, 60000, 1200),
    totalClicks: clampInt(input.totalClicks, 1, 100000, 1),
    startDelayMs: clampInt(input.startDelayMs, 0, 60000, 3000),
    offsetAfterQrMs: clampInt(input.offsetAfterQrMs, 0, 10000, 250),
    randomJitterPx: clampInt(input.randomJitterPx, 0, 50, 3),
    screenWidth: clampInt(input.screenWidth, 320, 4096, 1080),
    screenHeight: clampInt(input.screenHeight, 480, 4096, 2400),
    productCount: clampInt(input.productCount, 0, 5000, 0),
    rowStep: clampInt(input.rowStep, 1, 100, 1),
    qtyStep: clampInt(input.qtyStep, 1, 1000, 1),
    repeatByQuantity: Boolean(input.repeatByQuantity),
    points: sanitizeTapPoints(input.points),
    lastQrSessionId: cleanSessionId,
    updatedAt: serverTimestamp(),
  };

  if (input.apkRepo !== undefined) {
    qrUpdateBody.apkRepo = sanitizeApkRepo(input.apkRepo);
  }
  if (Array.isArray(input.items)) {
    qrUpdateBody.items = sanitizeProductItems(input.items);
  }
  if (input.runnerConfig) {
    qrUpdateBody.runnerConfig = sanitizeRunnerConfig(input.runnerConfig);
  }
  if (input.autoClickProfile) {
    qrUpdateBody.autoClickProfile = sanitizeAutoClickProfile(
      input.autoClickProfile
    );
  }

  try {
    await updateDoc(ref, qrUpdateBody);
  } catch (error) {
    verifiedQrSessions.delete(cleanSessionId);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface SyncChannelSnapshot {
  intervalMs: number;
  totalClicks: number;
  startDelayMs: number;
  offsetAfterQrMs: number;
  randomJitterPx: number;
  screenWidth: number;
  screenHeight: number;
  productCount: number;
  rowStep: number;
  qtyStep: number;
  repeatByQuantity: boolean;
  points: TapPoint[];
  apkRepo?: string;
  apkVersionName?: string;
  apkVersionCode?: number;
  apkDownloadUrl?: string;
  hasItems: boolean;
  items: ProductItem[];
  runnerConfig?: RunnerConfig;
  autoClickProfile?: AutoClickProfile;
  lastQrSessionId?: string;
  updatedAtMs: number | null;
}

function parseSyncChannelDoc(raw: Record<string, unknown>): SyncChannelSnapshot {
  const updatedAtTs =
    raw.updatedAt instanceof Timestamp ? raw.updatedAt : null;
  const hasItems = Array.isArray(raw.items);
  return {
    intervalMs: clampInt(Number(raw.intervalMs), 200, 60000, 1200),
    totalClicks: clampInt(Number(raw.totalClicks), 1, 100000, 1),
    startDelayMs: clampInt(Number(raw.startDelayMs), 0, 60000, 3000),
    offsetAfterQrMs: clampInt(Number(raw.offsetAfterQrMs), 0, 10000, 250),
    randomJitterPx: clampInt(Number(raw.randomJitterPx), 0, 50, 3),
    screenWidth: clampInt(Number(raw.screenWidth), 320, 4096, 1080),
    screenHeight: clampInt(Number(raw.screenHeight), 480, 4096, 2400),
    productCount: clampInt(Number(raw.productCount), 0, 5000, 0),
    rowStep: clampInt(Number(raw.rowStep), 1, 100, 1),
    qtyStep: clampInt(Number(raw.qtyStep), 1, 1000, 1),
    repeatByQuantity: Boolean(raw.repeatByQuantity),
    points: Array.isArray(raw.points)
      ? sanitizeTapPoints(raw.points as TapPoint[])
      : sanitizeTapPoints([]),
    apkRepo:
      typeof raw.apkRepo === 'string' ? sanitizeApkRepo(raw.apkRepo) : undefined,
    apkVersionName:
      typeof raw.apkVersionName === 'string'
        ? sanitizeVersionName(raw.apkVersionName)
        : undefined,
    apkVersionCode:
      typeof raw.apkVersionCode === 'number'
        ? clampInt(raw.apkVersionCode, 0, 100000, 0)
        : undefined,
    apkDownloadUrl:
      typeof raw.apkDownloadUrl === 'string'
        ? sanitizeHttpsUrl(raw.apkDownloadUrl)
        : undefined,
    hasItems,
    items: hasItems ? sanitizeProductItems(raw.items as ProductItem[]) : [],
    runnerConfig:
      raw.runnerConfig && typeof raw.runnerConfig === 'object'
        ? sanitizeRunnerConfig(raw.runnerConfig as RunnerConfig)
        : undefined,
    autoClickProfile:
      raw.autoClickProfile && typeof raw.autoClickProfile === 'object'
        ? sanitizeAutoClickProfile(raw.autoClickProfile as AutoClickProfile)
        : undefined,
    lastQrSessionId:
      typeof raw.lastQrSessionId === 'string' &&
      /^qrs_[a-zA-Z0-9_-]{20,60}$/.test(raw.lastQrSessionId)
        ? raw.lastQrSessionId
        : undefined,
    updatedAtMs: updatedAtTs ? updatedAtTs.toMillis() : Date.now(),
  };
}

export async function fetchSyncChannelOnce(
  channelId: string
): Promise<SyncChannelSnapshot | null> {
  if (!isValidChannelIdFormat(channelId)) {
    throw new Error('Mã phiên QR không hợp lệ.');
  }
  const path = `syncChannels/${channelId}`;
  const ref = doc(db, 'syncChannels', channelId);
  try {
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) return null;
    return parseSyncChannelDoc(snap.data() as Record<string, unknown>);
  } catch (serverErr) {
    const msg =
      serverErr instanceof Error ? serverErr.message.toLowerCase() : '';
    if (
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('network')
    ) {
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) return null;
        return parseSyncChannelDoc(snap.data() as Record<string, unknown>);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.GET, path);
      }
    }
    handleFirestoreError(serverErr, OperationType.GET, path);
  }
}

export function subscribeSyncChannel(
  channelId: string,
  onSnapshotData: (data: SyncChannelSnapshot | null) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  const path = `syncChannels/${channelId}`;
  const ref = doc(db, 'syncChannels', channelId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onSnapshotData(null);
        return;
      }
      onSnapshotData(parseSyncChannelDoc(snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export async function deleteSyncChannel(channelId: string): Promise<void> {
  if (!isValidChannelIdFormat(channelId)) return;
  const path = `syncChannels/${channelId}`;
  const ref = doc(db, 'syncChannels', channelId);
  try {
    await deleteDoc(ref);
    knownChannelDocs.delete(channelId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface QrLoginApproval {
  sessionId: string;
  channelId: string;
  accountLabel: string;
  apkRepo?: string;
  ownerSecret?: string;
  createdAtMs: number | null;
}

export function subscribeQrLoginSession(
  sessionId: string,
  onApproved: (approval: QrLoginApproval) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  const path = `qrLoginSessions/${sessionId}`;
  const ref = doc(db, 'qrLoginSessions', sessionId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const raw = snap.data() as Record<string, unknown>;
      const status = typeof raw.status === 'string' ? raw.status : '';
      const channelId =
        typeof raw.channelId === 'string' ? raw.channelId.trim() : '';
      if (status !== 'approved' || !isValidChannelIdFormat(channelId)) return;
      const accountLabel =
        typeof raw.accountLabel === 'string' && raw.accountLabel.trim()
          ? raw.accountLabel.trim().slice(0, 80)
          : `Mobile (${channelId.slice(0, 10)})`;
      const apkRepo =
        typeof raw.apkRepo === 'string'
          ? sanitizeApkRepo(raw.apkRepo) || undefined
          : undefined;
      const rawSecret =
        typeof raw.ownerSecret === 'string' ? raw.ownerSecret.trim() : '';
      const ownerSecret = isValidOwnerSecretFormat(rawSecret)
        ? rawSecret
        : undefined;
      const createdAtTs =
        raw.createdAt instanceof Timestamp ? raw.createdAt : null;
      onApproved({
        sessionId,
        channelId,
        accountLabel,
        apkRepo,
        ownerSecret,
        createdAtMs: createdAtTs ? createdAtTs.toMillis() : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export type LiveRunAction = 'start' | 'step' | 'stop';

export interface LiveRunSignal {
  runId: string;
  action: LiveRunAction;
  stepIndex: number;
  intervalMs: number;
  startDelayMs: number;
  offsetAfterQrMs: number;
  totalCycles: number;
  source: 'android' | 'web';
  updatedAtMs: number;
  fromServer: boolean;
}

export function subscribeLiveRunSignal(
  channelId: string,
  onSignal: (signal: LiveRunSignal) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  if (!isValidChannelIdFormat(channelId)) {
    return () => {};
  }
  const path = `syncChannels/${channelId}/live/run`;
  const ref = doc(db, 'syncChannels', channelId, 'live', 'run');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const raw = snap.data() as Record<string, unknown>;
      const runId = typeof raw.runId === 'string' ? raw.runId.trim() : '';
      const action = raw.action;
      if (
        !runId ||
        (action !== 'start' && action !== 'step' && action !== 'stop')
      ) {
        return;
      }
      const ts = raw.updatedAt instanceof Timestamp ? raw.updatedAt : null;
      const source = raw.source === 'web' ? 'web' : 'android';
      onSignal({
        runId,
        action,
        stepIndex: clampInt(Number(raw.stepIndex), 0, 100000, 0),
        intervalMs: clampInt(Number(raw.intervalMs), 200, 60000, 1200),
        startDelayMs: clampInt(Number(raw.startDelayMs), 0, 60000, 0),
        offsetAfterQrMs: clampInt(Number(raw.offsetAfterQrMs), 0, 10000, 250),
        totalCycles: clampInt(Number(raw.totalCycles), 1, 100000, 1),
        source,
        updatedAtMs: ts ? ts.toMillis() : Date.now(),
        fromServer: !snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );
}

export async function publishLiveRunSignal(
  channelId: string,
  input: {
    runId: string;
    action: LiveRunAction;
    stepIndex: number;
    intervalMs: number;
    startDelayMs: number;
    offsetAfterQrMs: number;
    totalCycles: number;
    source?: 'android' | 'web';
  }
): Promise<void> {
  if (!isValidChannelIdFormat(channelId)) return;
  const ref = doc(db, 'syncChannels', channelId, 'live', 'run');
  const cleanRunId =
    input.runId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) ||
    `run_${Date.now()}`;
  try {
    await setDoc(ref, {
      runId: cleanRunId,
      action: input.action,
      stepIndex: clampInt(input.stepIndex, 0, 100000, 0),
      intervalMs: clampInt(input.intervalMs, 200, 60000, 1200),
      startDelayMs: clampInt(input.startDelayMs, 0, 60000, 0),
      offsetAfterQrMs: clampInt(input.offsetAfterQrMs, 0, 10000, 250),
      totalCycles: clampInt(input.totalCycles, 1, 100000, 1),
      source: input.source ?? 'web',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking operational signal
  }
}

// ============================================================================
// Cross-Device Live Check Progress (/syncChannels/{channelId}/live/progress)
// ============================================================================

export type CheckProgressStatus = 'idle' | 'running' | 'paused' | 'completed';
export type CheckProgressSource = 'web' | 'android' | 'ios';

export interface CheckProgressSnapshot {
  cursorIndex: number;
  totalSteps: number;
  status: CheckProgressStatus;
  queueSignature: string;
  lastCode: string;
  updatedByLabel: string;
  updatedBySource: CheckProgressSource;
  updatedAtMs: number;
  fromServer: boolean;
}

export function computeQueueSignature(
  items: ProductItem[],
  totalSteps: number
): string {
  const firstCode = items.length > 0 ? items[0].code.trim().slice(0, 16) : '';
  const lastCode =
    items.length > 0 ? items[items.length - 1].code.trim().slice(0, 16) : '';
  return `${items.length}:${Math.max(0, Math.round(totalSteps))}:${firstCode}:${lastCode}`.slice(
    0,
    64
  );
}

export function subscribeCheckProgress(
  channelId: string,
  onProgress: (progress: CheckProgressSnapshot | null) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  if (!isValidChannelIdFormat(channelId)) {
    return () => {};
  }
  const path = `syncChannels/${channelId}/live/progress`;
  const ref = doc(db, 'syncChannels', channelId, 'live', 'progress');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onProgress(null);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const statusRaw = raw.status;
      const status: CheckProgressStatus =
        statusRaw === 'running' ||
        statusRaw === 'paused' ||
        statusRaw === 'completed' ||
        statusRaw === 'idle'
          ? statusRaw
          : 'paused';
      const sourceRaw = raw.updatedBySource;
      const updatedBySource: CheckProgressSource =
        sourceRaw === 'android' || sourceRaw === 'ios' || sourceRaw === 'web'
          ? sourceRaw
          : 'web';
      const ts = raw.updatedAt instanceof Timestamp ? raw.updatedAt : null;
      onProgress({
        cursorIndex: clampInt(Number(raw.cursorIndex), 0, 100000, 0),
        totalSteps: clampInt(Number(raw.totalSteps), 0, 100000, 0),
        status,
        queueSignature:
          typeof raw.queueSignature === 'string'
            ? raw.queueSignature.slice(0, 64)
            : '',
        lastCode:
          typeof raw.lastCode === 'string' ? raw.lastCode.slice(0, 200) : '',
        updatedByLabel:
          typeof raw.updatedByLabel === 'string' && raw.updatedByLabel.trim()
            ? raw.updatedByLabel.trim().slice(0, 80)
            : 'Thiết bị khác',
        updatedBySource,
        updatedAtMs: ts ? ts.toMillis() : Date.now(),
        fromServer: !snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );
}

export async function publishCheckProgress(
  channelId: string,
  input: {
    cursorIndex: number;
    totalSteps: number;
    status: CheckProgressStatus;
    queueSignature?: string;
    lastCode?: string;
    updatedByLabel: string;
    updatedBySource?: CheckProgressSource;
  }
): Promise<void> {
  if (!isValidChannelIdFormat(channelId)) return;
  const ref = doc(db, 'syncChannels', channelId, 'live', 'progress');
  const safeLabel =
    input.updatedByLabel.trim().slice(0, 80) || 'Web QRBatch';
  try {
    await setDoc(ref, {
      cursorIndex: clampInt(input.cursorIndex, 0, 100000, 0),
      totalSteps: clampInt(input.totalSteps, 0, 100000, 0),
      status: input.status,
      queueSignature: (input.queueSignature ?? '').slice(0, 64),
      lastCode: (input.lastCode ?? '').slice(0, 200),
      updatedByLabel: safeLabel,
      updatedBySource: input.updatedBySource ?? 'web',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking operational progress sync
  }
}

// ============================================================================
// Account-Based Check Session Memberships (/sessionMemberships/{membershipId})
// ============================================================================

export type SessionMemberRole = 'member' | 'editor';
export type SessionMemberStatus = 'invited' | 'active';

export interface SessionMembership {
  id: string;
  channelId: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  sessionName: string;
  memberEmail: string;
  memberUid: string;
  memberName: string;
  role: SessionMemberRole;
  status: SessionMemberStatus;
  createdAtMs: number | null;
  updatedAtMs: number | null;
  joinedAtMs: number | null;
}

export function normalizeEmailAddress(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmailAddress(raw);
  return (
    email.length >= 3 &&
    email.length <= 120 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

function deterministicHash16(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function buildMembershipId(channelId: string, email: string): string {
  const safeChannel = channelId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const hash = deterministicHash16(normalizeEmailAddress(email));
  return `${safeChannel}_m_${hash}`;
}

function parseSessionMembershipDoc(
  id: string,
  raw: Record<string, unknown>
): SessionMembership | null {
  const channelId =
    typeof raw.channelId === 'string' ? raw.channelId.trim() : '';
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId.trim() : '';
  const memberEmail =
    typeof raw.memberEmail === 'string'
      ? normalizeEmailAddress(raw.memberEmail)
      : '';
  if (!isValidChannelIdFormat(channelId) || !ownerId || !memberEmail) {
    return null;
  }
  const createdTs = raw.createdAt instanceof Timestamp ? raw.createdAt : null;
  const updatedTs = raw.updatedAt instanceof Timestamp ? raw.updatedAt : null;
  const joinedTs = raw.joinedAt instanceof Timestamp ? raw.joinedAt : null;
  const role: SessionMemberRole = raw.role === 'editor' ? 'editor' : 'member';
  const status: SessionMemberStatus =
    raw.status === 'active' ? 'active' : 'invited';

  return {
    id,
    channelId,
    ownerId,
    ownerEmail: typeof raw.ownerEmail === 'string' ? raw.ownerEmail : '',
    ownerName:
      typeof raw.ownerName === 'string' && raw.ownerName.trim()
        ? raw.ownerName.trim()
        : 'Chủ phiên',
    sessionName:
      typeof raw.sessionName === 'string' && raw.sessionName.trim()
        ? raw.sessionName.trim()
        : 'Phiên kiểm kho',
    memberEmail,
    memberUid: typeof raw.memberUid === 'string' ? raw.memberUid : '',
    memberName: typeof raw.memberName === 'string' ? raw.memberName : '',
    role,
    status,
    createdAtMs: createdTs ? createdTs.toMillis() : null,
    updatedAtMs: updatedTs ? updatedTs.toMillis() : null,
    joinedAtMs: joinedTs ? joinedTs.toMillis() : null,
  };
}

export async function inviteSessionMember(params: {
  channelId: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  sessionName: string;
  memberEmail: string;
  memberName?: string;
  role: SessionMemberRole;
}): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== params.ownerId) {
    throw new Error('Vui lòng đăng nhập tài khoản để thêm thành viên.');
  }
  if (!isValidChannelIdFormat(params.channelId)) {
    throw new Error('Mã kênh phiên kiểm không hợp lệ.');
  }
  const cleanEmail = normalizeEmailAddress(params.memberEmail);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Email thành viên không hợp lệ.');
  }
  const ownerEmailClean = normalizeEmailAddress(params.ownerEmail);
  if (ownerEmailClean && cleanEmail === ownerEmailClean) {
    throw new Error('Email này chính là tài khoản chủ phiên hiện tại.');
  }

  const membershipId = buildMembershipId(params.channelId, cleanEmail);
  const path = `sessionMemberships/${membershipId}`;
  const ref = doc(db, 'sessionMemberships', membershipId);
  const safeOwnerName = (params.ownerName.trim() || ownerEmailClean || 'Chủ phiên').slice(0, 80);
  const safeSessionName = (params.sessionName.trim() || 'Phiên kiểm chung').slice(0, 80);
  const safeMemberName = (params.memberName?.trim() || '').slice(0, 80);

  let alreadyExists = false;
  try {
    const existing = await getDoc(ref);
    alreadyExists = existing.exists();
  } catch {
    alreadyExists = false;
  }

  if (alreadyExists) {
    try {
      await updateDoc(ref, {
        role: params.role,
        sessionName: safeSessionName,
        ...(safeMemberName ? { memberName: safeMemberName } : {}),
        updatedAt: serverTimestamp(),
      });
      return membershipId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        channelId: params.channelId,
        ownerId: params.ownerId,
        ownerEmail: ownerEmailClean.slice(0, 120),
        ownerName: safeOwnerName,
        sessionName: safeSessionName,
        memberEmail: cleanEmail,
        memberUid: '',
        memberName: safeMemberName,
        role: params.role,
        status: 'invited',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return membershipId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return membershipId;
}

export async function updateSessionMemberRole(
  membershipId: string,
  role: SessionMemberRole
): Promise<void> {
  const path = `sessionMemberships/${membershipId}`;
  const ref = doc(db, 'sessionMemberships', membershipId);
  try {
    await updateDoc(ref, {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acceptSessionMembership(
  membershipId: string,
  memberUid: string,
  memberName: string
): Promise<void> {
  const path = `sessionMemberships/${membershipId}`;
  const ref = doc(db, 'sessionMemberships', membershipId);
  const safeName = (memberName.trim() || 'Thành viên').slice(0, 80);
  try {
    await updateDoc(ref, {
      memberUid,
      memberName: safeName,
      status: 'active',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeSessionMember(membershipId: string): Promise<void> {
  const path = `sessionMemberships/${membershipId}`;
  const ref = doc(db, 'sessionMemberships', membershipId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeOwnedSessionMembers(
  ownerId: string,
  channelId: string,
  onMembers: (members: SessionMembership[]) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  if (!ownerId || !isValidChannelIdFormat(channelId)) {
    onMembers([]);
    return () => {};
  }
  const path = 'sessionMemberships';
  const q = query(
    collection(db, 'sessionMemberships'),
    where('ownerId', '==', ownerId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: SessionMembership[] = [];
      snap.forEach((docSnap) => {
        const parsed = parseSessionMembershipDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed && parsed.channelId === channelId) {
          list.push(parsed);
        }
      });
      list.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onMembers(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );
}

export function subscribeSharedSessionsForEmail(
  memberEmail: string,
  onSessions: (sessions: SessionMembership[]) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  const cleanEmail = normalizeEmailAddress(memberEmail);
  if (!isValidEmailAddress(cleanEmail)) {
    onSessions([]);
    return () => {};
  }
  const path = 'sessionMemberships';
  const q = query(
    collection(db, 'sessionMemberships'),
    where('memberEmail', '==', cleanEmail),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: SessionMembership[] = [];
      snap.forEach((docSnap) => {
        const parsed = parseSessionMembershipDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) {
          list.push(parsed);
        }
      });
      list.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onSessions(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );
}

export async function updateSyncChannelAsEditor(
  channelId: string,
  membershipId: string,
  input: SyncChannelInput
): Promise<void> {
  if (!isValidChannelIdFormat(channelId)) {
    throw new Error('Mã kênh đồng bộ không hợp lệ.');
  }
  const path = `syncChannels/${channelId}`;
  const ref = doc(db, 'syncChannels', channelId);
  const body: Record<string, unknown> = {
    intervalMs: clampInt(input.intervalMs, 200, 60000, 1200),
    totalClicks: clampInt(input.totalClicks, 1, 100000, 1),
    startDelayMs: clampInt(input.startDelayMs, 0, 60000, 3000),
    offsetAfterQrMs: clampInt(input.offsetAfterQrMs, 0, 10000, 250),
    randomJitterPx: clampInt(input.randomJitterPx, 0, 50, 3),
    screenWidth: clampInt(input.screenWidth, 320, 4096, 1080),
    screenHeight: clampInt(input.screenHeight, 480, 4096, 2400),
    productCount: clampInt(input.productCount, 0, 5000, 0),
    rowStep: clampInt(input.rowStep, 1, 100, 1),
    qtyStep: clampInt(input.qtyStep, 1, 1000, 1),
    repeatByQuantity: Boolean(input.repeatByQuantity),
    points: sanitizeTapPoints(input.points),
    lastMemberId: membershipId,
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(input.items)) {
    body.items = sanitizeProductItems(input.items);
  }
  if (input.runnerConfig) {
    body.runnerConfig = sanitizeRunnerConfig(input.runnerConfig);
  }
  if (input.autoClickProfile) {
    body.autoClickProfile = sanitizeAutoClickProfile(input.autoClickProfile);
  }
  try {
    await updateDoc(ref, body);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Check Sessions (/syncChannels/{channelId}/sessions/{sessionId})
// ============================================================================

export type CheckSessionStatus = 'active' | 'completed';
export type CheckSessionSource = 'web' | 'android' | 'ios';

export interface CheckSessionRecord {
  id: string;
  channelId: string;
  name: string;
  description: string;
  status: CheckSessionStatus;
  createdByLabel: string;
  createdBySource: CheckSessionSource;
  totalSteps: number;
  completedSteps: number;
  members: string[];
  ownerId?: string;
  allowedEmails: string[];
  endKeyHash?: string;
  createdAtMs: number;
  updatedAtMs: number;
  endedAtMs: number | null;
}

function generateCheckSessionId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += CHANNEL_ALPHABET[bytes[i] % CHANNEL_ALPHABET.length];
  }
  return `chk_${Date.now().toString(36)}_${suffix}`;
}

function sanitizeAllowedEmailsList(emails: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of emails) {
    const normalized = raw.trim().toLowerCase().slice(0, 120);
    if (!normalized || !normalized.includes('@') || normalized.length < 3) {
      continue;
    }
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    clean.push(normalized);
    if (clean.length >= 30) break;
  }
  return clean;
}

function sanitizeMembersList(
  members: string[],
  fallbackLabel: string
): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of members) {
    const trimmed = raw.trim().slice(0, 80);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= 30) break;
  }
  if (clean.length === 0) {
    clean.push((fallbackLabel.trim() || 'Thành viên').slice(0, 80));
  }
  return clean;
}

function parseCheckSessionDoc(
  id: string,
  channelId: string,
  raw: Record<string, unknown>
): CheckSessionRecord | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const status: CheckSessionStatus =
    raw.status === 'completed' ? 'completed' : 'active';
  const sourceRaw = raw.createdBySource;
  const createdBySource: CheckSessionSource =
    sourceRaw === 'android' || sourceRaw === 'ios' || sourceRaw === 'web'
      ? sourceRaw
      : 'web';
  const createdByLabel =
    typeof raw.createdByLabel === 'string' && raw.createdByLabel.trim()
      ? raw.createdByLabel.trim().slice(0, 80)
      : 'Chủ phiên';
  const rawMembers = Array.isArray(raw.members)
    ? raw.members.filter((m): m is string => typeof m === 'string')
    : [];
  const rawAllowedEmails = Array.isArray(raw.allowedEmails)
    ? raw.allowedEmails.filter((e): e is string => typeof e === 'string')
    : [];
  const createdTs = raw.createdAt instanceof Timestamp ? raw.createdAt : null;
  const updatedTs = raw.updatedAt instanceof Timestamp ? raw.updatedAt : null;
  const endedTs = raw.endedAt instanceof Timestamp ? raw.endedAt : null;

  return {
    id,
    channelId,
    name: name.slice(0, 80),
    description:
      typeof raw.description === 'string'
        ? raw.description.trim().slice(0, 300)
        : '',
    status,
    createdByLabel,
    createdBySource,
    totalSteps: clampInt(Number(raw.totalSteps), 0, 100000, 0),
    completedSteps: clampInt(Number(raw.completedSteps), 0, 100000, 0),
    members: sanitizeMembersList(rawMembers, createdByLabel),
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId.trim() : undefined,
    allowedEmails: sanitizeAllowedEmailsList(rawAllowedEmails),
    endKeyHash:
      typeof raw.endKeyHash === 'string' && /^[a-f0-9]{64}$/.test(raw.endKeyHash)
        ? raw.endKeyHash
        : undefined,
    createdAtMs: createdTs ? createdTs.toMillis() : Date.now(),
    updatedAtMs: updatedTs ? updatedTs.toMillis() : Date.now(),
    endedAtMs: endedTs ? endedTs.toMillis() : null,
  };
}

export async function syncSessionRegistry(
  ownerSecret: string,
  channelId: string,
  sessionIds: string[]
): Promise<void> {
  if (
    !isValidOwnerSecretFormat(ownerSecret) ||
    !isValidChannelIdFormat(channelId)
  ) {
    return;
  }
  const cleanIds = Array.from(
    new Set(sessionIds.filter((id) => isValidCheckSessionIdFormat(id)))
  ).slice(0, 50);
  const ref = doc(db, 'sessionRegistries', ownerSecret);
  try {
    await setDoc(ref, {
      channelId,
      sessionIds: cleanIds,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking registry mirror for mobile opener
  }
}

export async function removeSessionFromRegistry(
  ownerSecret: string,
  channelId: string,
  sessionIdToRemove: string
): Promise<void> {
  if (
    !isValidOwnerSecretFormat(ownerSecret) ||
    !isValidChannelIdFormat(channelId) ||
    !isValidCheckSessionIdFormat(sessionIdToRemove)
  ) {
    return;
  }
  const ref = doc(db, 'sessionRegistries', ownerSecret);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const rawIds = Array.isArray(snap.data()?.sessionIds)
      ? (snap.data().sessionIds as unknown[]).filter(
          (v): v is string =>
            typeof v === 'string' && isValidCheckSessionIdFormat(v)
        )
      : [];
    const nextIds = rawIds.filter((id) => id !== sessionIdToRemove).slice(0, 50);
    await setDoc(ref, {
      channelId,
      sessionIds: nextIds,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking registry cleanup
  }
}

export function subscribeOpenerRegistryCheckSessions(
  channelId: string,
  ownerSecret: string,
  onSessions: (sessions: CheckSessionRecord[]) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  const cleanSecret = ownerSecret.trim();
  if (
    !isValidChannelIdFormat(channelId) ||
    !isValidOwnerSecretFormat(cleanSecret)
  ) {
    onSessions([]);
    return () => {};
  }

  let disposed = false;
  const sessionMap = new Map<string, CheckSessionRecord>();
  const docUnsubs = new Map<string, Unsubscribe>();

  const emitSorted = () => {
    if (disposed) return;
    const list = Array.from(sessionMap.values()).sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'active' ? -1 : 1;
      }
      return b.updatedAtMs - a.updatedAtMs;
    });
    onSessions(list);
  };

  const syncDocListeners = (nextIds: string[]) => {
    const keepSet = new Set(nextIds);
    for (const [id, unsub] of docUnsubs.entries()) {
      if (!keepSet.has(id)) {
        unsub();
        docUnsubs.delete(id);
        sessionMap.delete(id);
      }
    }
    if (nextIds.length === 0) {
      emitSorted();
      return;
    }
    for (const sessionId of nextIds) {
      if (docUnsubs.has(sessionId)) continue;
      const docRef = doc(db, 'syncChannels', channelId, 'sessions', sessionId);
      const unsubDoc = onSnapshot(
        docRef,
        (docSnap) => {
          if (disposed) return;
          if (!docSnap.exists()) {
            sessionMap.delete(sessionId);
          } else {
            const parsed = parseCheckSessionDoc(
              docSnap.id,
              channelId,
              docSnap.data() as Record<string, unknown>
            );
            if (parsed) {
              sessionMap.set(sessionId, parsed);
            } else {
              sessionMap.delete(sessionId);
            }
          }
          emitSorted();
        },
        () => {
          // Non-fatal individual session listener error
        }
      );
      docUnsubs.set(sessionId, unsubDoc);
    }
  };

  const regPath = `sessionRegistries/${cleanSecret}`;
  const regRef = doc(db, 'sessionRegistries', cleanSecret);
  const unsubReg = onSnapshot(
    regRef,
    (snap) => {
      if (disposed) return;
      if (!snap.exists()) {
        syncDocListeners([]);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      const regChannel =
        typeof data.channelId === 'string' ? data.channelId.trim() : '';
      if (regChannel && regChannel !== channelId) {
        syncDocListeners([]);
        return;
      }
      const ids = Array.isArray(data.sessionIds)
        ? Array.from(
            new Set(
              (data.sessionIds as unknown[]).filter(
                (v): v is string =>
                  typeof v === 'string' && isValidCheckSessionIdFormat(v)
              )
            )
          ).slice(0, 50)
        : [];
      syncDocListeners(ids);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, regPath);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );

  return () => {
    disposed = true;
    unsubReg();
    for (const unsub of docUnsubs.values()) {
      unsub();
    }
    docUnsubs.clear();
    sessionMap.clear();
  };
}

export function subscribeOwnedCheckSessions(
  channelId: string,
  onSessions: (sessions: CheckSessionRecord[]) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  if (!isValidChannelIdFormat(channelId) || !auth.currentUser) {
    onSessions([]);
    return () => {};
  }
  const path = `syncChannels/${channelId}/sessions`;
  const q = query(
    collection(db, 'syncChannels', channelId, 'sessions'),
    where('channelId', '==', channelId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CheckSessionRecord[] = [];
      snap.forEach((docSnap) => {
        const parsed = parseCheckSessionDoc(
          docSnap.id,
          channelId,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) list.push(parsed);
      });
      list.sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'active' ? -1 : 1;
        }
        return b.updatedAtMs - a.updatedAtMs;
      });
      onSessions(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );
}

export function subscribeInvitedCheckSessions(
  channelId: string,
  memberEmail: string,
  onSessions: (sessions: CheckSessionRecord[]) => void,
  onFailure?: (err: Error) => void
): Unsubscribe {
  const normalizedEmail = memberEmail.trim().toLowerCase();
  if (
    !isValidChannelIdFormat(channelId) ||
    !normalizedEmail ||
    !auth.currentUser
  ) {
    onSessions([]);
    return () => {};
  }
  const path = `syncChannels/${channelId}/sessions`;
  const q = query(
    collection(db, 'syncChannels', channelId, 'sessions'),
    where('channelId', '==', channelId),
    where('allowedEmails', 'array-contains', normalizedEmail),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CheckSessionRecord[] = [];
      snap.forEach((docSnap) => {
        const parsed = parseCheckSessionDoc(
          docSnap.id,
          channelId,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) list.push(parsed);
      });
      list.sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'active' ? -1 : 1;
        }
        return b.updatedAtMs - a.updatedAtMs;
      });
      onSessions(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFailure && wrapped instanceof Error) {
          onFailure(wrapped);
        }
      }
    }
  );
}

export async function createCheckSession(
  channelId: string,
  input: {
    name: string;
    description?: string;
    createdByLabel: string;
    createdBySource?: CheckSessionSource;
    totalSteps?: number;
    members?: string[];
    allowedEmails?: string[];
    ownerId?: string;
    ownerSecret?: string;
  }
): Promise<string> {
  if (!isValidChannelIdFormat(channelId)) {
    throw new Error('Mã kênh phiên kiểm chưa sẵn sàng.');
  }
  const cleanName = input.name.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Vui lòng nhập tên phiên kiểm.');
  }
  const cleanDesc = (input.description ?? '').trim().slice(0, 300);
  const safeCreator = (input.createdByLabel.trim() || 'Chủ phiên').slice(0, 80);
  const allowedEmails = sanitizeAllowedEmailsList(input.allowedEmails ?? []);
  const members = sanitizeMembersList(
    [safeCreator, ...(input.members ?? [])],
    safeCreator
  );
  const sessionId = generateCheckSessionId();
  const path = `syncChannels/${channelId}/sessions/${sessionId}`;
  const ref = doc(db, 'syncChannels', channelId, 'sessions', sessionId);

  const validOwnerSecret =
    input.ownerSecret && isValidOwnerSecretFormat(input.ownerSecret.trim())
      ? input.ownerSecret.trim()
      : '';
  const endKeyHash = validOwnerSecret
    ? await computeCheckSessionEndKeyHash(validOwnerSecret, sessionId)
    : '';

  const payload: Record<string, unknown> = {
    channelId,
    name: cleanName,
    description: cleanDesc,
    status: 'active',
    createdByLabel: safeCreator,
    createdBySource: input.createdBySource ?? 'web',
    totalSteps: clampInt(input.totalSteps ?? 0, 0, 100000, 0),
    completedSteps: 0,
    members,
    allowedEmails,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.ownerId && input.ownerId.trim()) {
    payload.ownerId = input.ownerId.trim().slice(0, 128);
  }
  if (endKeyHash) {
    payload.endKeyHash = endKeyHash;
  }

  try {
    await setDoc(ref, payload);
    if (validOwnerSecret) {
      // Prepend into private opener registry for paired mobile devices
      try {
        const regRef = doc(db, 'sessionRegistries', validOwnerSecret);
        const regSnap = await getDoc(regRef);
        const existingIds =
          regSnap.exists() && Array.isArray(regSnap.data()?.sessionIds)
            ? (regSnap.data().sessionIds as unknown[]).filter(
                (v): v is string =>
                  typeof v === 'string' && isValidCheckSessionIdFormat(v)
              )
            : [];
        const nextIds = [
          sessionId,
          ...existingIds.filter((id) => id !== sessionId),
        ].slice(0, 50);
        await setDoc(regRef, {
          channelId,
          sessionIds: nextIds,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking registry update
      }
    }
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addMemberToCheckSession(
  channelId: string,
  session: CheckSessionRecord,
  input: {
    email: string;
    label?: string;
    ownerSecret?: string;
  }
): Promise<void> {
  if (!isValidChannelIdFormat(channelId) || !session.id.trim()) return;
  const normalizedEmail = input.email.trim().toLowerCase().slice(0, 120);
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Vui lòng nhập email thành viên hợp lệ.');
  }
  const nextAllowedEmails = sanitizeAllowedEmailsList([
    ...session.allowedEmails,
    normalizedEmail,
  ]);
  const displayLabel = (
    input.label?.trim() ||
    normalizedEmail.split('@')[0] ||
    normalizedEmail
  ).slice(0, 80);
  const nextMembers = sanitizeMembersList(
    [...session.members, displayLabel],
    session.createdByLabel
  );
  const path = `syncChannels/${channelId}/sessions/${session.id}`;
  const ref = doc(db, 'syncChannels', channelId, 'sessions', session.id);
  const body: Record<string, unknown> = {
    allowedEmails: nextAllowedEmails,
    members: nextMembers,
    updatedAt: serverTimestamp(),
  };
  if (
    !auth.currentUser &&
    input.ownerSecret &&
    isValidOwnerSecretFormat(input.ownerSecret.trim())
  ) {
    body.endProof = await computeCheckSessionEndProof(
      input.ownerSecret.trim(),
      session.id
    );
  }
  try {
    await updateDoc(ref, body);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeMemberFromCheckSession(
  channelId: string,
  session: CheckSessionRecord,
  emailToRemove: string,
  ownerSecret?: string
): Promise<void> {
  if (!isValidChannelIdFormat(channelId) || !session.id.trim()) return;
  const normalized = emailToRemove.trim().toLowerCase();
  const nextAllowedEmails = session.allowedEmails.filter(
    (e) => e.toLowerCase() !== normalized
  );
  const emailPrefix = normalized.split('@')[0] || '';
  const opener = session.members[0] || session.createdByLabel;
  const restMembers = session.members.slice(1).filter((m) => {
    const lower = m.toLowerCase();
    return lower !== normalized && (emailPrefix === '' || lower !== emailPrefix);
  });
  const nextMembers = sanitizeMembersList([opener, ...restMembers], opener);
  const path = `syncChannels/${channelId}/sessions/${session.id}`;
  const ref = doc(db, 'syncChannels', channelId, 'sessions', session.id);
  const body: Record<string, unknown> = {
    allowedEmails: nextAllowedEmails,
    members: nextMembers,
    updatedAt: serverTimestamp(),
  };
  if (
    !auth.currentUser &&
    ownerSecret &&
    isValidOwnerSecretFormat(ownerSecret.trim())
  ) {
    body.endProof = await computeCheckSessionEndProof(
      ownerSecret.trim(),
      session.id
    );
  }
  try {
    await updateDoc(ref, body);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCheckSessionProgress(
  channelId: string,
  sessionId: string,
  input: {
    completedSteps?: number;
    totalSteps?: number;
    members?: string[];
  }
): Promise<void> {
  if (!isValidChannelIdFormat(channelId) || !sessionId.trim()) return;
  const path = `syncChannels/${channelId}/sessions/${sessionId}`;
  const ref = doc(db, 'syncChannels', channelId, 'sessions', sessionId);
  const body: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof input.completedSteps === 'number') {
    body.completedSteps = clampInt(input.completedSteps, 0, 100000, 0);
  }
  if (typeof input.totalSteps === 'number') {
    body.totalSteps = clampInt(input.totalSteps, 0, 100000, 0);
  }
  if (Array.isArray(input.members) && input.members.length > 0) {
    body.members = sanitizeMembersList(input.members, 'Thành viên');
  }
  try {
    await updateDoc(ref, body);
  } catch {
    // Non-blocking progress sync for check session card
  }
}

export async function endCheckSession(
  channelId: string,
  sessionId: string,
  input?: {
    completedSteps?: number;
    totalSteps?: number;
    ownerSecret?: string;
  }
): Promise<void> {
  if (!isValidChannelIdFormat(channelId) || !sessionId.trim()) return;
  const path = `syncChannels/${channelId}/sessions/${sessionId}`;
  const ref = doc(db, 'syncChannels', channelId, 'sessions', sessionId);
  const body: Record<string, unknown> = {
    status: 'completed',
    endedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (typeof input?.completedSteps === 'number') {
    body.completedSteps = clampInt(input.completedSteps, 0, 100000, 0);
  }
  if (typeof input?.totalSteps === 'number') {
    body.totalSteps = clampInt(input.totalSteps, 0, 100000, 0);
  }
  if (
    !auth.currentUser &&
    input?.ownerSecret &&
    isValidOwnerSecretFormat(input.ownerSecret.trim())
  ) {
    body.endProof = await computeCheckSessionEndProof(
      input.ownerSecret.trim(),
      sessionId
    );
  }
  try {
    await updateDoc(ref, body);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCheckSession(
  channelId: string,
  sessionId: string
): Promise<void> {
  if (!isValidChannelIdFormat(channelId) || !sessionId.trim()) return;
  const path = `syncChannels/${channelId}/sessions/${sessionId}`;
  const ref = doc(db, 'syncChannels', channelId, 'sessions', sessionId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
