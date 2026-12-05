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

function buildAuthHeaders(sessionToken: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  return headers;
}

export async function fetchGithubStatus(
  sessionToken: string | null
): Promise<GithubStatusResponse> {
  const res = await fetch('/api/github/status', {
    credentials: 'include',
    headers: buildAuthHeaders(sessionToken),
  });
  if (!res.ok) {
    throw new Error('Không thể kiểm tra trạng thái kết nối GitHub.');
  }
  return (await res.json()) as GithubStatusResponse;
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
  sessionToken: string | null
): Promise<void> {
  await fetch('/api/github/disconnect', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(sessionToken),
  });
}

export async function pushAndroidSourceToGithub(params: {
  sessionToken: string | null;
  repo: string;
  versionName: string;
  files: Array<{ path: string; content: string }>;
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
      commitMessage: `chore(android): update QRBatch Auto Click v${params.versionName}`,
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
  const res = await fetch(`/api/github/workflow-status?${qs.toString()}`, {
    credentials: 'include',
    headers: buildAuthHeaders(params.sessionToken),
  });
  if (!res.ok) {
    return { found: false };
  }
  return (await res.json()) as GithubWorkflowRunStatus;
}
