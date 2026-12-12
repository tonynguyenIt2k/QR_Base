import type { AutoClickProfile } from '../types';
import { getAndroidProjectFiles } from './androidProjectGenerator';
import { getIosProjectFiles } from './iosProjectGenerator';
import { safeStorageGet, safeStorageSet } from './compat';
import {
  APK_TEMPLATE_VERSION_CODE,
  APK_TEMPLATE_VERSION_NAME,
  compareSemver,
  normalizeGithubRepo,
} from './githubRelease';

export interface GithubUserProfile {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GithubStatusResponse {
  configured: boolean;
  connected: boolean;
  user: GithubUserProfile | null;
  scopes: string[];
  callbackUrl: string;
}

export interface GithubPushResult {
  ok: boolean;
  repo: string;
  branch: string;
  commitSha: string;
  shortSha: string;
  commitUrl: string;
  actionsUrl: string;
  filesCount: number;
}

export interface GithubWorkflowRunStatus {
  found: boolean;
  id?: number;
  status?: string;
  conclusion?: string | null;
  htmlUrl?: string;
  name?: string;
  updatedAt?: string;
}

export interface GithubRepoVersionState {
  repo: string;
  repoVersionName: string;
  repoVersionCode: number;
  workflowOutdated: boolean;
  latestRun: GithubWorkflowRunStatus | null;
}

export type AutoPushPhase =
  | 'idle'
  | 'pushing'
  | 'building'
  | 'succeeded'
  | 'error';

export interface AutoPushSnapshot {
  repo: string;
  versionName: string;
  phase: AutoPushPhase;
  pushResult: GithubPushResult | null;
  workflowRun: GithubWorkflowRunStatus | null;
  error: string | null;
}

const AUTO_PUSH_MARKER_PREFIX = 'qrbatch_gh_autopush_v1:';
const AUTO_PUSH_COOLDOWN_MS = 5 * 60 * 1000;

let sharedSessionToken: string | null = null;
const autoPushSnapshots = new Map<string, AutoPushSnapshot>();
const autoPushInFlight = new Map<string, Promise<AutoPushSnapshot>>();
const autoPushListeners = new Set<(snapshot: AutoPushSnapshot) => void>();
const activePollTimers = new Map<string, number>();

export function setSharedGithubSessionToken(token: string | null): void {
  sharedSessionToken = token;
}

export function getSharedGithubSessionToken(): string | null {
  return sharedSessionToken;
}

function buildIdleSnapshot(repo: string): AutoPushSnapshot {
  return {
    repo,
    versionName: APK_TEMPLATE_VERSION_NAME,
    phase: 'idle',
    pushResult: null,
    workflowRun: null,
    error: null,
  };
}

export function getAutoPushSnapshot(rawRepo: string): AutoPushSnapshot {
  const repo = normalizeGithubRepo(rawRepo);
  if (!repo) return buildIdleSnapshot('');
  return autoPushSnapshots.get(repo) ?? buildIdleSnapshot(repo);
}

export function subscribeAutoPushState(
  listener: (snapshot: AutoPushSnapshot) => void
): () => void {
  autoPushListeners.add(listener);
  return () => {
    autoPushListeners.delete(listener);
  };
}

function emitAutoPushSnapshot(snapshot: AutoPushSnapshot): void {
  if (snapshot.repo) {
    autoPushSnapshots.set(snapshot.repo, snapshot);
  }
  autoPushListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function isRunActive(run: GithubWorkflowRunStatus | null | undefined): boolean {
  if (!run || !run.found) return false;
  const st = (run.status || '').toLowerCase();
  return (
    st === 'queued' ||
    st === 'in_progress' ||
    st === 'requested' ||
    st === 'waiting' ||
    st === 'pending'
  );
}

function buildAuthHeaders(sessionToken: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  const resolved = sessionToken ?? sharedSessionToken;
  if (resolved) {
    headers.Authorization = `Bearer ${resolved}`;
  }
  return headers;
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

const OFFLINE_GITHUB_STATUS: GithubStatusResponse = {
  configured: false,
  connected: false,
  user: null,
  scopes: [],
  callbackUrl: '',
};

export async function fetchGithubStatus(
  sessionToken: string | null = null
): Promise<GithubStatusResponse> {
  try {
    const res = await fetch('/api/github/status', {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (!res.ok || !isJsonResponse(res)) {
      return OFFLINE_GITHUB_STATUS;
    }
    const data = (await res.json()) as Partial<GithubStatusResponse>;
    if (typeof data.connected !== 'boolean') {
      return OFFLINE_GITHUB_STATUS;
    }
    return {
      configured: Boolean(data.configured),
      connected: data.connected,
      user: data.user ?? null,
      scopes: Array.isArray(data.scopes) ? data.scopes : [],
      callbackUrl: typeof data.callbackUrl === 'string' ? data.callbackUrl : '',
    };
  } catch {
    return OFFLINE_GITHUB_STATUS;
  }
}

export async function fetchGithubAuthUrl(): Promise<{
  url: string;
  callbackUrl: string;
}> {
  const res = await fetch('/api/github/auth-url', {
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  const data = (await res.json()) as {
    url?: string;
    callbackUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Không thể khởi tạo liên kết đăng nhập GitHub.');
  }
  return {
    url: data.url,
    callbackUrl: data.callbackUrl || `${window.location.origin}/api/github/callback`,
  };
}

export async function disconnectGithubSession(
  sessionToken: string | null = null
): Promise<void> {
  await fetch('/api/github/disconnect', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(sessionToken),
  });
  sharedSessionToken = null;
}

export async function pushAndroidSourceToGithub(params: {
  sessionToken: string | null;
  repo: string;
  versionName: string;
  files: Array<{ path: string; content: string; encoding?: 'utf-8' | 'base64' }>;
}): Promise<GithubPushResult> {
  const res = await fetch('/api/github/push', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(params.sessionToken),
    },
    body: JSON.stringify({
      repo: params.repo,
      versionName: params.versionName,
      commitMessage: `chore(mobile): update QRBatch Android APK & iOS Keyboard v${params.versionName}`,
      files: params.files,
    }),
  });

  const data = (await res.json()) as Partial<GithubPushResult> & {
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Không thể đẩy mã nguồn lên GitHub.');
  }

  return data as GithubPushResult;
}

export async function fetchGithubWorkflowStatus(params: {
  sessionToken: string | null;
  repo: string;
  sha?: string;
}): Promise<GithubWorkflowRunStatus> {
  const qs = new URLSearchParams({ repo: params.repo });
  if (params.sha) {
    qs.set('sha', params.sha);
  }
  try {
    const res = await fetch(`/api/github/workflow-status?${qs.toString()}`, {
      credentials: 'include',
      headers: buildAuthHeaders(params.sessionToken),
    });
    if (!res.ok || !isJsonResponse(res)) {
      return { found: false };
    }
    return (await res.json()) as GithubWorkflowRunStatus;
  } catch {
    return { found: false };
  }
}

export async function fetchGithubRepoVersion(params: {
  sessionToken: string | null;
  repo: string;
}): Promise<GithubRepoVersionState | null> {
  const qs = new URLSearchParams({ repo: params.repo });
  try {
    const res = await fetch(`/api/github/repo-version?${qs.toString()}`, {
      credentials: 'include',
      headers: buildAuthHeaders(params.sessionToken),
    });
    if (!res.ok || !isJsonResponse(res)) {
      return null;
    }
    return (await res.json()) as GithubRepoVersionState;
  } catch {
    return null;
  }
}

function startBackgroundWorkflowPoll(params: {
  repo: string;
  sessionToken: string | null;
  commitSha?: string;
  pushResult: GithubPushResult | null;
}): void {
  if (typeof window === 'undefined') return;
  const { repo, sessionToken, commitSha, pushResult } = params;

  const existing = activePollTimers.get(repo);
  if (existing !== undefined) {
    window.clearTimeout(existing);
    activePollTimers.delete(repo);
  }

  let attempts = 0;
  const poll = async () => {
    attempts += 1;
    if (attempts > 45) {
      activePollTimers.delete(repo);
      return;
    }

    try {
      const run = await fetchGithubWorkflowStatus({
        sessionToken,
        repo,
        sha: commitSha,
      });

      if (run.found) {
        if (run.status === 'completed') {
          activePollTimers.delete(repo);
          if (run.conclusion === 'success') {
            emitAutoPushSnapshot({
              repo,
              versionName: APK_TEMPLATE_VERSION_NAME,
              phase: 'succeeded',
              pushResult,
              workflowRun: run,
              error: null,
            });
          } else {
            emitAutoPushSnapshot({
              repo,
              versionName: APK_TEMPLATE_VERSION_NAME,
              phase: 'error',
              pushResult,
              workflowRun: run,
              error: `GitHub Actions báo lỗi (${run.conclusion || 'failed'}).`,
            });
          }
          return;
        }

        emitAutoPushSnapshot({
          repo,
          versionName: APK_TEMPLATE_VERSION_NAME,
          phase: 'building',
          pushResult,
          workflowRun: run,
          error: null,
        });
      }
    } catch {
      // Retry on transient network hiccup
    }

    const nextTimer = window.setTimeout(() => {
      void poll();
    }, 8000);
    activePollTimers.set(repo, nextTimer);
  };

  const firstTimer = window.setTimeout(() => {
    void poll();
  }, 3500);
  activePollTimers.set(repo, firstTimer);
}

function wasRecentlyAutoPushed(repo: string): boolean {
  const raw = safeStorageGet(`${AUTO_PUSH_MARKER_PREFIX}${repo}`);
  if (!raw) return false;
  const parts = raw.split('|');
  if (parts.length !== 3) return false;
  const [ver, codeStr, tsStr] = parts;
  const ts = Number.parseInt(tsStr, 10) || 0;
  return (
    ver === APK_TEMPLATE_VERSION_NAME &&
    codeStr === String(APK_TEMPLATE_VERSION_CODE) &&
    Date.now() - ts < AUTO_PUSH_COOLDOWN_MS
  );
}

function markAutoPushed(repo: string): void {
  safeStorageSet(
    `${AUTO_PUSH_MARKER_PREFIX}${repo}`,
    `${APK_TEMPLATE_VERSION_NAME}|${APK_TEMPLATE_VERSION_CODE}|${Date.now()}`
  );
}

export async function tryAutoPushLatestApk(params: {
  repo: string;
  profile: AutoClickProfile;
  effectiveIntervalMs: number;
  effectiveTotalClicks: number;
  syncChannelId: string;
  sessionToken?: string | null;
  forceRetry?: boolean;
}): Promise<AutoPushSnapshot> {
  const repo = normalizeGithubRepo(params.repo);
  if (!repo) {
    return buildIdleSnapshot('');
  }

  const key = `${repo}@${APK_TEMPLATE_VERSION_NAME}#${APK_TEMPLATE_VERSION_CODE}`;
  const inFlight = autoPushInFlight.get(key);
  if (inFlight && !params.forceRetry) {
    return inFlight;
  }

  const effectiveToken = params.sessionToken ?? sharedSessionToken;

  const task = (async (): Promise<AutoPushSnapshot> => {
    try {
      const status = await fetchGithubStatus(effectiveToken);
      if (!status.connected) {
        return getAutoPushSnapshot(repo);
      }

      const repoState = await fetchGithubRepoVersion({
        sessionToken: effectiveToken,
        repo,
      });
      if (!repoState) {
        return getAutoPushSnapshot(repo);
      }

      // If GitHub Actions is already queued or building, attach poller instead of pushing again
      if (isRunActive(repoState.latestRun)) {
        const current = getAutoPushSnapshot(repo);
        const buildingSnap: AutoPushSnapshot = {
          repo,
          versionName: APK_TEMPLATE_VERSION_NAME,
          phase: 'building',
          pushResult: current.pushResult,
          workflowRun: repoState.latestRun,
          error: null,
        };
        emitAutoPushSnapshot(buildingSnap);
        startBackgroundWorkflowPoll({
          repo,
          sessionToken: effectiveToken,
          commitSha: current.pushResult?.commitSha,
          pushResult: current.pushResult,
        });
        return buildingSnap;
      }

      const versionDiff = repoState.repoVersionName
        ? compareSemver(APK_TEMPLATE_VERSION_NAME, repoState.repoVersionName)
        : 1;
      const hasNewerVersion =
        versionDiff > 0 ||
        (versionDiff === 0 &&
          APK_TEMPLATE_VERSION_CODE > repoState.repoVersionCode);
      const needsPush = hasNewerVersion || repoState.workflowOutdated;

      if (!needsPush) {
        const idleSnap = buildIdleSnapshot(repo);
        emitAutoPushSnapshot(idleSnap);
        return idleSnap;
      }

      if (!params.forceRetry && wasRecentlyAutoPushed(repo)) {
        return getAutoPushSnapshot(repo);
      }

      const pushingSnap: AutoPushSnapshot = {
        repo,
        versionName: APK_TEMPLATE_VERSION_NAME,
        phase: 'pushing',
        pushResult: null,
        workflowRun: null,
        error: null,
      };
      emitAutoPushSnapshot(pushingSnap);

      // NEVER embed a personal syncChannelId into the shared public GitHub Release APK/IPA;
      // every device must obtain its own channel exclusively via login or QR session join.
      const androidFiles = getAndroidProjectFiles(
        params.profile,
        params.effectiveIntervalMs,
        params.effectiveTotalClicks,
        '',
        repo
      );
      const iosFiles = getIosProjectFiles('', repo);
      const allFiles = [
        ...androidFiles.map((f) => ({ path: f.path, content: f.content })),
        ...iosFiles.map((f) => ({
          path: f.path,
          content: f.content,
          ...(f.encoding ? { encoding: f.encoding } : {}),
        })),
      ];

      const pushResult = await pushAndroidSourceToGithub({
        sessionToken: effectiveToken,
        repo,
        versionName: APK_TEMPLATE_VERSION_NAME,
        files: allFiles,
      });

      markAutoPushed(repo);

      const buildingSnap: AutoPushSnapshot = {
        repo,
        versionName: APK_TEMPLATE_VERSION_NAME,
        phase: 'building',
        pushResult,
        workflowRun: null,
        error: null,
      };
      emitAutoPushSnapshot(buildingSnap);

      startBackgroundWorkflowPoll({
        repo,
        sessionToken: effectiveToken,
        commitSha: pushResult.commitSha,
        pushResult,
      });

      return buildingSnap;
    } catch (err) {
      const errSnap: AutoPushSnapshot = {
        repo,
        versionName: APK_TEMPLATE_VERSION_NAME,
        phase: 'error',
        pushResult: null,
        workflowRun: null,
        error:
          err instanceof Error
            ? err.message
            : 'Không thể tự động đẩy bản mới lên GitHub.',
      };
      emitAutoPushSnapshot(errSnap);
      return errSnap;
    } finally {
      autoPushInFlight.delete(key);
    }
  })();

  autoPushInFlight.set(key, task);
  return task;
}
