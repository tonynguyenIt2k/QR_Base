import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const SESSION_COOKIE_NAME = 'qrbatch_gh_session';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PUSH_FILES = 80;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024;
const GITHUB_API_BASE = 'https://api.github.com';

interface GithubUserInfo {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

interface GithubSession {
  accessToken: string;
  user: GithubUserInfo;
  scopes: string[];
  createdAt: number;
  expiresAt: number;
}

interface PendingOAuthState {
  createdAt: number;
  origin: string;
}

interface PushFileItem {
  path: string;
  content: string;
  encoding?: 'utf-8' | 'base64';
}

const pendingOAuthStates = new Map<string, PendingOAuthState>();
const githubSessions = new Map<string, GithubSession>();

function cleanupExpiredStores(): void {
  const now = Date.now();
  for (const [state, info] of pendingOAuthStates.entries()) {
    if (now - info.createdAt > OAUTH_STATE_TTL_MS) {
      pendingOAuthStates.delete(state);
    }
  }
  for (const [sid, session] of githubSessions.entries()) {
    if (now > session.expiresAt) {
      githubSessions.delete(sid);
    }
  }
}

function getServerGithubToken(): string {
  return (process.env.GITHUB_TOKEN || '').trim();
}

function getGithubOAuthConfig(): {
  clientId: string;
  clientSecret: string;
  configured: boolean;
} {
  const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean((clientId && clientSecret) || getServerGithubToken()),
  };
}

function getAppBaseUrl(): string {
  const raw = (process.env.APP_URL || '').trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  return `http://localhost:${PORT}`;
}

function getGithubCallbackUrl(): string {
  return `${getAppBaseUrl()}/api/github/callback`;
}

function getAllowedOrigin(): string {
  try {
    return new URL(getAppBaseUrl()).origin;
  } catch {
    return `http://localhost:${PORT}`;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractSessionId(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (/^[a-f0-9]{64}$/.test(token)) {
      return token;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[SESSION_COOKIE_NAME];
  if (fromCookie && /^[a-f0-9]{64}$/.test(fromCookie)) {
    return fromCookie;
  }
  return null;
}

function getActiveSession(req: Request): { sid: string; session: GithubSession } | null {
  cleanupExpiredStores();
  const sid = extractSessionId(req);
  if (sid) {
    const session = githubSessions.get(sid);
    if (session) {
      if (Date.now() > session.expiresAt) {
        githubSessions.delete(sid);
      } else {
        return { sid, session };
      }
    }
  }
  const serverToken = getServerGithubToken();
  if (serverToken) {
    const now = Date.now();
    return {
      sid: 'server_env_token',
      session: {
        accessToken: serverToken,
        user: {
          login: 'github-auto',
          name: 'GitHub Auto',
          avatarUrl: '',
          htmlUrl: 'https://github.com',
        },
        scopes: ['repo', 'workflow'],
        createdAt: now,
        expiresAt: now + SESSION_TTL_MS,
      },
    };
  }
  return null;
}

function setSessionCookie(res: Response, sid: string): void {
  const isHttps = getAppBaseUrl().startsWith('https://');
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response): void {
  const isHttps = getAppBaseUrl().startsWith('https://');
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyMutationRequest(req: Request, res: Response, next: NextFunction): void {
  const xRequestedWith = req.headers['x-requested-with'];
  const originHeader = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();

  if (typeof originHeader === 'string' && originHeader.length > 0) {
    try {
      const parsedOrigin = new URL(originHeader);
      const allowedOrigin = getAllowedOrigin();
      const hostMatches = expectedHost && parsedOrigin.host === expectedHost;
      const appOriginMatches = parsedOrigin.origin === allowedOrigin;
      if (!hostMatches && !appOriginMatches) {
        res.status(403).json({ error: 'Nguồn yêu cầu không hợp lệ.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Nguồn yêu cầu không hợp lệ.' });
      return;
    }
  } else if (xRequestedWith !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'Thiếu tiêu đề xác thực yêu cầu.' });
    return;
  }

  next();
}

function parseGithubRepoSlug(raw: unknown): { owner: string; repo: string; fullName: string } | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (
    !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(owner) ||
    !/^[a-zA-Z0-9._-]{1,100}$/.test(repo) ||
    repo === '.' ||
    repo === '..'
  ) {
    return null;
  }
  return { owner, repo, fullName: `${owner}/${repo}` };
}

function isValidRelativeRepoPath(rawPath: unknown): rawPath is string {
  if (typeof rawPath !== 'string') return false;
  if (rawPath.length === 0 || rawPath.length > 260) return false;
  if (rawPath.startsWith('/') || rawPath.endsWith('/') || rawPath.includes('\\')) {
    return false;
  }
  const segments = rawPath.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return false;
    if (!/^[a-zA-Z0-9._-]+$/.test(seg)) return false;
  }
  return true;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

async function githubApiFetch(
  accessToken: string,
  apiPath: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const url = `${GITHUB_API_BASE}${apiPath}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'QRBatch-AutoClick-Builder',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      } else {
        data = { items: parsed };
      }
    } catch {
      data = { message: text.slice(0, 300) };
    }
  }

  return { ok: response.ok, status: response.status, data };
}

function renderOAuthCallbackHtml(payload: {
  ok: boolean;
  message: string;
  sessionToken?: string;
  user?: GithubUserInfo;
  targetOrigin: string;
}): string {
  const postData = payload.ok
    ? {
        type: 'GITHUB_OAUTH_SUCCESS',
        sessionToken: payload.sessionToken,
        user: payload.user,
      }
    : {
        type: 'GITHUB_OAUTH_ERROR',
        error: payload.message,
      };

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kết nối GitHub - QRBatch</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #faf8ff; color: #131b2e; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { background: #ffffff; border: 1px solid #c3c6d7; border-radius: 12px; padding: 24px; max-width: 400px; text-align: center; box-shadow: 0 4px 16px rgba(19, 27, 46, 0.08); }
    h1 { font-size: 16px; margin: 0 0 8px; color: ${payload.ok ? '#006c49' : '#ba1a1a'}; }
    p { font-size: 13px; color: #434655; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${payload.ok ? 'Kết nối GitHub thành công' : 'Không thể kết nối GitHub'}</h1>
    <p>${escapeHtml(payload.message)}</p>
  </div>
  <script>
    (function() {
      var data = ${safeJsonForScript(postData)};
      var target = ${safeJsonForScript(payload.targetOrigin)};
      try {
        if (window.opener) {
          window.opener.postMessage(data, target || window.location.origin);
          window.setTimeout(function() { window.close(); }, 350);
        } else {
          window.setTimeout(function() { window.location.href = '/'; }, 600);
        }
      } catch (e) {
        if (window.opener) {
          window.opener.postMessage(data, window.location.origin);
          window.setTimeout(function() { window.close(); }, 350);
        } else {
          window.setTimeout(function() { window.location.href = '/'; }, 600);
        }
      }
    })();
  </script>
</body>
</html>`;
}

async function createServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' }));

  // 1. Check GitHub OAuth configuration & current user session
  app.get('/api/github/status', (req: Request, res: Response) => {
    const cfg = getGithubOAuthConfig();
    const active = getActiveSession(req);
    res.json({
      configured: cfg.configured,
      connected: Boolean(active),
      user: active ? active.session.user : null,
      scopes: active ? active.session.scopes : [],
      callbackUrl: getGithubCallbackUrl(),
    });
  });

  // 2. Construct GitHub OAuth URL for direct popup opening
  app.get('/api/github/auth-url', (_req: Request, res: Response) => {
    cleanupExpiredStores();
    const cfg = getGithubOAuthConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      res.status(503).json({
        error:
          'Chưa cấu hình GITHUB_CLIENT_ID và GITHUB_CLIENT_SECRET trong biến môi trường.',
        callbackUrl: getGithubCallbackUrl(),
      });
      return;
    }

    const state = crypto.randomBytes(24).toString('hex');
    pendingOAuthStates.set(state, {
      createdAt: Date.now(),
      origin: getAllowedOrigin(),
    });

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: getGithubCallbackUrl(),
      scope: 'repo workflow',
      state,
      allow_signup: 'false',
    });

    res.json({
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
      callbackUrl: getGithubCallbackUrl(),
    });
  });

  // 3. GitHub OAuth callback (handles both /api/github/callback and /api/github/callback/)
  const handleGithubCallback = async (req: Request, res: Response): Promise<void> => {
    const targetOrigin = getAllowedOrigin();
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
    const oauthErrorDesc =
      typeof req.query.error_description === 'string'
        ? req.query.error_description.trim()
        : '';

    if (oauthError) {
      res.status(400).send(
        renderOAuthCallbackHtml({
          ok: false,
          message: oauthErrorDesc || `GitHub từ chối xác thực (${oauthError}).`,
          targetOrigin,
        })
      );
      return;
    }

    const pending = state ? pendingOAuthStates.get(state) : undefined;
    if (state) {
      pendingOAuthStates.delete(state);
    }

    if (!code || !pending || Date.now() - pending.createdAt > OAUTH_STATE_TTL_MS) {
      res.status(400).send(
        renderOAuthCallbackHtml({
          ok: false,
          message: 'Phiên xác thực đã hết hạn hoặc không hợp lệ. Vui lòng thử kết nối lại.',
          targetOrigin,
        })
      );
      return;
    }

    const cfg = getGithubOAuthConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      res.status(503).send(
        renderOAuthCallbackHtml({
          ok: false,
          message: 'Thiếu cấu hình GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET trên máy chủ.',
          targetOrigin: pending.origin,
        })
      );
      return;
    }

    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'QRBatch-AutoClick-Builder',
        },
        body: JSON.stringify({
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          code,
          redirect_uri: getGithubCallbackUrl(),
        }),
      });

      const tokenJson = (await tokenRes.json()) as Record<string, unknown>;
      const accessToken =
        typeof tokenJson.access_token === 'string' ? tokenJson.access_token : '';
      if (!accessToken) {
        const errMsg =
          typeof tokenJson.error_description === 'string'
            ? tokenJson.error_description
            : 'GitHub không trả về mã truy cập.';
        res.status(400).send(
          renderOAuthCallbackHtml({
            ok: false,
            message: errMsg,
            targetOrigin: pending.origin,
          })
        );
        return;
      }

      const rawScopes = typeof tokenJson.scope === 'string' ? tokenJson.scope : '';
      const scopes = rawScopes
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const userRes = await githubApiFetch(accessToken, '/user');
      if (!userRes.ok || typeof userRes.data.login !== 'string') {
        res.status(401).send(
          renderOAuthCallbackHtml({
            ok: false,
            message: 'Không thể đọc thông tin tài khoản GitHub.',
            targetOrigin: pending.origin,
          })
        );
        return;
      }

      const user: GithubUserInfo = {
        login: userRes.data.login,
        name:
          typeof userRes.data.name === 'string' && userRes.data.name.trim()
            ? userRes.data.name.trim()
            : userRes.data.login,
        avatarUrl:
          typeof userRes.data.avatar_url === 'string'
            ? userRes.data.avatar_url
            : '',
        htmlUrl:
          typeof userRes.data.html_url === 'string'
            ? userRes.data.html_url
            : `https://github.com/${userRes.data.login}`,
      };

      const sid = crypto.randomBytes(32).toString('hex');
      const now = Date.now();
      githubSessions.set(sid, {
        accessToken,
        user,
        scopes,
        createdAt: now,
        expiresAt: now + SESSION_TTL_MS,
      });

      setSessionCookie(res, sid);
      res.status(200).send(
        renderOAuthCallbackHtml({
          ok: true,
          message: `Đã kết nối tài khoản @${user.login}. Cửa sổ này sẽ tự đóng...`,
          sessionToken: sid,
          user,
          targetOrigin: pending.origin,
        })
      );
    } catch {
      res.status(502).send(
        renderOAuthCallbackHtml({
          ok: false,
          message: 'Lỗi kết nối tới GitHub trong lúc hoàn tất đăng nhập.',
          targetOrigin: pending.origin,
        })
      );
    }
  };

  app.get(['/api/github/callback', '/api/github/callback/'], (req, res) => {
    void handleGithubCallback(req, res);
  });

  // 4. Disconnect GitHub session
  app.post('/api/github/disconnect', verifyMutationRequest, (req: Request, res: Response) => {
    const sid = extractSessionId(req);
    if (sid) {
      githubSessions.delete(sid);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // 5. Atomic 1-commit push of generated Android project + workflow to GitHub
  app.post('/api/github/push', verifyMutationRequest, async (req: Request, res: Response) => {
    const active = getActiveSession(req);
    if (!active) {
      res.status(401).json({
        error: 'Chưa kết nối tài khoản GitHub hoặc phiên đã hết hạn. Vui lòng kết nối lại.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const repoInfo = parseGithubRepoSlug(body?.repo);
    if (!repoInfo) {
      res.status(400).json({
        error: 'Tên kho GitHub không hợp lệ (cần đúng dạng ten-tai-khoan/ten-repo).',
      });
      return;
    }

    const rawFiles = body?.files;
    if (!Array.isArray(rawFiles) || rawFiles.length === 0 || rawFiles.length > MAX_PUSH_FILES) {
      res.status(400).json({
        error: `Danh sách tệp đẩy lên không hợp lệ (1–${MAX_PUSH_FILES} tệp).`,
      });
      return;
    }

    const files: PushFileItem[] = [];
    const seenPaths = new Set<string>();
    let totalBytes = 0;

    for (const item of rawFiles) {
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: 'Định dạng tệp không hợp lệ.' });
        return;
      }
      const f = item as Record<string, unknown>;
      if (!isValidRelativeRepoPath(f.path) || typeof f.content !== 'string') {
        res.status(400).json({
          error: `Đường dẫn tệp không hợp lệ: ${String(f.path ?? '')}`,
        });
        return;
      }
      if (seenPaths.has(f.path)) continue;
      seenPaths.add(f.path);
      totalBytes += Buffer.byteLength(f.content, 'utf8');
      if (totalBytes > MAX_TOTAL_BYTES) {
        res.status(413).json({ error: 'Tổng dung lượng mã nguồn vượt quá 2 MB.' });
        return;
      }
      const encoding: 'utf-8' | 'base64' =
        f.encoding === 'base64' ? 'base64' : 'utf-8';
      files.push({ path: f.path, content: f.content, encoding });
    }

    const versionName =
      typeof body?.versionName === 'string' && /^\d+\.\d+\.\d+$/.test(body.versionName.trim())
        ? body.versionName.trim()
        : '';
    const commitMessageRaw =
      typeof body?.commitMessage === 'string' && body.commitMessage.trim()
        ? body.commitMessage.trim().slice(0, 180)
        : versionName
          ? `chore(android): update QRBatch Auto Click v${versionName}`
          : 'chore(android): update QRBatch Auto Click source';

    const { owner, repo, fullName } = repoInfo;
    const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const token = active.session.accessToken;

    try {
      // Step 1: Verify repo exists & user has push permission
      const repoRes = await githubApiFetch(token, repoPath);
      if (!repoRes.ok) {
        res.status(repoRes.status === 404 ? 404 : 403).json({
          error:
            repoRes.status === 404
              ? `Không tìm thấy kho GitHub "${fullName}" hoặc tài khoản @${active.session.user.login} không có quyền truy cập.`
              : `Không thể truy cập kho "${fullName}" (${String(repoRes.data.message || repoRes.status)}).`,
        });
        return;
      }

      const permissions = repoRes.data.permissions as Record<string, unknown> | undefined;
      if (permissions && permissions.push === false) {
        res.status(403).json({
          error: `Tài khoản @${active.session.user.login} không có quyền ghi (push) vào kho "${fullName}".`,
        });
        return;
      }

      const defaultBranch =
        typeof repoRes.data.default_branch === 'string' && repoRes.data.default_branch
          ? repoRes.data.default_branch
          : 'main';

      // Step 2: Get HEAD ref of default branch (initialize empty repo if needed)
      let headSha = '';
      let baseTreeSha = '';
      const refPath = `${repoPath}/git/ref/heads/${encodeURIComponent(defaultBranch)}`;
      const refRes = await githubApiFetch(token, refPath);

      if (refRes.ok && refRes.data.object && typeof refRes.data.object === 'object') {
        const refObj = refRes.data.object as Record<string, unknown>;
        headSha = typeof refObj.sha === 'string' ? refObj.sha : '';
      } else if (refRes.status === 404 || refRes.status === 409) {
        // Empty repository: initialize with README.md via Contents API so Git Data API works
        const initRes = await githubApiFetch(token, `${repoPath}/contents/README.md`, {
          method: 'PUT',
          body: JSON.stringify({
            message: 'chore: initialize repository',
            content: Buffer.from('# QRBatch Auto Click\n', 'utf8').toString('base64'),
            branch: defaultBranch,
          }),
        });
        if (!initRes.ok) {
          res.status(initRes.status).json({
            error: `Kho "${fullName}" đang trống và không thể khởi tạo nhánh "${defaultBranch}": ${String(initRes.data.message || initRes.status)}`,
          });
          return;
        }
        const commitObj = initRes.data.commit as Record<string, unknown> | undefined;
        headSha = typeof commitObj?.sha === 'string' ? commitObj.sha : '';
      } else {
        res.status(refRes.status).json({
          error: `Không thể đọc nhánh "${defaultBranch}": ${String(refRes.data.message || refRes.status)}`,
        });
        return;
      }

      if (!headSha) {
        res.status(502).json({ error: 'Không xác định được commit hiện tại trên GitHub.' });
        return;
      }

      // Step 3: Get base commit's tree SHA
      const commitRes = await githubApiFetch(
        token,
        `${repoPath}/git/commits/${encodeURIComponent(headSha)}`
      );
      if (commitRes.ok && commitRes.data.tree && typeof commitRes.data.tree === 'object') {
        const treeObj = commitRes.data.tree as Record<string, unknown>;
        baseTreeSha = typeof treeObj.sha === 'string' ? treeObj.sha : '';
      }
      if (!baseTreeSha) {
        res.status(502).json({ error: 'Không thể đọc cấu trúc cây mã nguồn trên GitHub.' });
        return;
      }

      // Step 4: Create blobs in controlled batches of 6
      const treeEntries: Array<{
        path: string;
        mode: string;
        type: 'blob';
        sha: string;
      }> = [];

      const BATCH_SIZE = 6;
      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        const batch = files.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          batch.map(async (file) => {
            const blobRes = await githubApiFetch(token, `${repoPath}/git/blobs`, {
              method: 'POST',
              body: JSON.stringify({
                content: file.content,
                encoding: file.encoding === 'base64' ? 'base64' : 'utf-8',
              }),
            });
            if (!blobRes.ok || typeof blobRes.data.sha !== 'string') {
              throw new Error(
                `Lỗi tạo blob cho ${file.path}: ${String(blobRes.data.message || blobRes.status)}`
              );
            }
            return {
              path: file.path,
              mode: file.path.endsWith('gradlew') ? '100755' : '100644',
              type: 'blob' as const,
              sha: blobRes.data.sha,
            };
          })
        );
        treeEntries.push(...results);
      }

      // Step 5: Create new Git Tree overlaid on baseTreeSha
      const createTreeRes = await githubApiFetch(token, `${repoPath}/git/trees`, {
        method: 'POST',
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: treeEntries,
        }),
      });
      if (!createTreeRes.ok || typeof createTreeRes.data.sha !== 'string') {
        res.status(createTreeRes.status).json({
          error: `Lỗi tạo Git tree trên GitHub: ${String(createTreeRes.data.message || createTreeRes.status)}`,
        });
        return;
      }
      const newTreeSha = createTreeRes.data.sha;

      // Step 6: Create commit pointing to newTreeSha with parent headSha
      const createCommitRes = await githubApiFetch(token, `${repoPath}/git/commits`, {
        method: 'POST',
        body: JSON.stringify({
          message: commitMessageRaw,
          tree: newTreeSha,
          parents: [headSha],
        }),
      });
      if (!createCommitRes.ok || typeof createCommitRes.data.sha !== 'string') {
        res.status(createCommitRes.status).json({
          error: `Lỗi tạo commit trên GitHub: ${String(createCommitRes.data.message || createCommitRes.status)}`,
        });
        return;
      }
      const newCommitSha = createCommitRes.data.sha;

      // Step 7: Fast-forward branch ref to newCommitSha
      const updateRefRes = await githubApiFetch(
        token,
        `${repoPath}/git/refs/heads/${encodeURIComponent(defaultBranch)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            sha: newCommitSha,
            force: false,
          }),
        }
      );

      if (!updateRefRes.ok) {
        const rawErr = String(updateRefRes.data.message || updateRefRes.status);
        const hint = rawErr.toLowerCase().includes('workflow')
          ? ' Tài khoản GitHub cần cấp đủ quyền "workflow" — hãy ngắt kết nối và kết nối lại GitHub.'
          : '';
        res.status(updateRefRes.status).json({
          error: `Không thể cập nhật nhánh ${defaultBranch}: ${rawErr}.${hint}`,
        });
        return;
      }

      res.json({
        ok: true,
        repo: fullName,
        branch: defaultBranch,
        commitSha: newCommitSha,
        shortSha: newCommitSha.slice(0, 7),
        commitUrl: `https://github.com/${fullName}/commit/${newCommitSha}`,
        actionsUrl: `https://github.com/${fullName}/actions`,
        filesCount: files.length,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Lỗi không xác định khi đẩy mã nguồn lên GitHub.',
      });
    }
  });

  // 6. Poll latest GitHub Actions build run for a pushed commit
  app.get('/api/github/workflow-status', async (req: Request, res: Response) => {
    const active = getActiveSession(req);
    if (!active) {
      res.status(401).json({ error: 'Chưa kết nối tài khoản GitHub.' });
      return;
    }

    const repoInfo = parseGithubRepoSlug(req.query.repo);
    if (!repoInfo) {
      res.status(400).json({ error: 'Tên kho GitHub không hợp lệ.' });
      return;
    }

    const commitSha =
      typeof req.query.sha === 'string' && /^[a-f0-9]{7,40}$/i.test(req.query.sha.trim())
        ? req.query.sha.trim().toLowerCase()
        : '';

    const { owner, repo } = repoInfo;
    const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const qs = commitSha
      ? `?head_sha=${encodeURIComponent(commitSha)}&per_page=5`
      : '?per_page=5';

    try {
      const runsRes = await githubApiFetch(
        active.session.accessToken,
        `${repoPath}/actions/runs${qs}`
      );
      if (!runsRes.ok) {
        res.status(runsRes.status).json({
          error: String(runsRes.data.message || 'Không thể kiểm tra trạng thái GitHub Actions.'),
        });
        return;
      }

      const runs = Array.isArray(runsRes.data.workflow_runs)
        ? (runsRes.data.workflow_runs as Array<Record<string, unknown>>)
        : [];
      const latest = runs[0];
      if (!latest) {
        res.json({ found: false });
        return;
      }

      res.json({
        found: true,
        id: latest.id,
        status: typeof latest.status === 'string' ? latest.status : 'queued',
        conclusion: typeof latest.conclusion === 'string' ? latest.conclusion : null,
        htmlUrl: typeof latest.html_url === 'string' ? latest.html_url : '',
        name: typeof latest.name === 'string' ? latest.name : 'Build APK',
        updatedAt: typeof latest.updated_at === 'string' ? latest.updated_at : '',
      });
    } catch {
      res.status(502).json({ error: 'Không thể kết nối GitHub Actions.' });
    }
  });

  // 7. Read live versionName/versionCode + active workflow status directly from GitHub repo
  app.get('/api/github/repo-version', async (req: Request, res: Response) => {
    const active = getActiveSession(req);
    if (!active) {
      res.status(401).json({ error: 'Chưa kết nối tài khoản GitHub.' });
      return;
    }

    const repoInfo = parseGithubRepoSlug(req.query.repo);
    if (!repoInfo) {
      res.status(400).json({ error: 'Tên kho GitHub không hợp lệ.' });
      return;
    }

    const { owner, repo } = repoInfo;
    const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const token = active.session.accessToken;

    try {
      const [gradleRes, workflowRes, runsRes] = await Promise.all([
        githubApiFetch(token, `${repoPath}/contents/app/build.gradle.kts`),
        githubApiFetch(token, `${repoPath}/contents/.github/workflows/build-apk.yml`),
        githubApiFetch(token, `${repoPath}/actions/runs?per_page=3`),
      ]);

      let repoVersionName = '';
      let repoVersionCode = 0;
      if (gradleRes.ok && typeof gradleRes.data.content === 'string') {
        const decoded = Buffer.from(
          gradleRes.data.content.replace(/\s+/g, ''),
          'base64'
        ).toString('utf8');
        const nameMatch = decoded.match(/versionName\s*=\s*"([^"]+)"/);
        const codeMatch = decoded.match(/versionCode\s*=\s*(\d+)/);
        if (nameMatch?.[1]) {
          repoVersionName = nameMatch[1].trim().replace(/^v/i, '');
        }
        if (codeMatch?.[1]) {
          repoVersionCode = Number.parseInt(codeMatch[1], 10) || 0;
        }
      }

      let workflowOutdated = false;
      if (workflowRes.ok && typeof workflowRes.data.content === 'string') {
        const wfText = Buffer.from(
          workflowRes.data.content.replace(/\s+/g, ''),
          'base64'
        ).toString('utf8');
        const hasReleaseStep = wfText.includes('gh release create');
        const hasStableSigning =
          wfText.includes('qrbatch-debug') || wfText.includes('debug.keystore');
        workflowOutdated = !hasReleaseStep || !hasStableSigning;
      } else if (workflowRes.status === 404) {
        workflowOutdated = true;
      }

      let latestRun: Record<string, unknown> | null = null;
      if (runsRes.ok && Array.isArray(runsRes.data.workflow_runs)) {
        const first = (runsRes.data.workflow_runs as Array<Record<string, unknown>>)[0];
        if (first) {
          latestRun = {
            found: true,
            id: first.id,
            status: typeof first.status === 'string' ? first.status : 'queued',
            conclusion: typeof first.conclusion === 'string' ? first.conclusion : null,
            htmlUrl: typeof first.html_url === 'string' ? first.html_url : '',
            name: typeof first.name === 'string' ? first.name : 'Build APK',
            updatedAt: typeof first.updated_at === 'string' ? first.updated_at : '',
          };
        }
      }

      res.json({
        repo: repoInfo.fullName,
        repoVersionName,
        repoVersionCode,
        workflowOutdated,
        latestRun,
      });
    } catch {
      res.status(502).json({ error: 'Không thể kiểm tra phiên bản hiện tại trên GitHub.' });
    }
  });

  // Mount Vite dev middleware in development, or serve built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QRBatch server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
