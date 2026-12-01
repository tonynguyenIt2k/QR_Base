export const DEFAULT_APK_GITHUB_REPO = 'tonynguyenit2k/autoclick';
export const APK_TEMPLATE_VERSION_NAME = '1.7.0';
export const APK_TEMPLATE_VERSION_CODE = 8;
export const DEFAULT_WEB_APP_URL =
  'https://ais-pre-fcsmxjaum4qqcebmo3hzva-816846408329.asia-southeast1.run.app';

export function getCurrentWebAppUrl(): string {
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin.startsWith('https://')
  ) {
    return window.location.origin;
  }
  return DEFAULT_WEB_APP_URL;
}

export interface ApkReleaseInfo {
  repo: string;
  tagName: string;
  versionName: string;
  downloadUrl: string;
  assetName: string;
  assetSizeBytes: number;
  publishedAt: string;
  releaseNotes: string;
  htmlUrl: string;
}

export function normalizeGithubRepo(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withoutUrl = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = withoutUrl.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const owner = parts[0].replace(/[^a-zA-Z0-9_.-]/g, '');
  const repo = parts[1].replace(/[^a-zA-Z0-9_.-]/g, '');
  if (!owner || !repo) return '';
  return `${owner}/${repo}`.slice(0, 120);
}

export function cleanVersionString(tag: string): string {
  return tag.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const partsA = cleanVersionString(a)
    .split('.')
    .map((n) => Number.parseInt(n.replace(/[^0-9]/g, ''), 10) || 0);
  const partsB = cleanVersionString(b)
    .split('.')
    .map((n) => Number.parseInt(n.replace(/[^0-9]/g, ''), 10) || 0);
  const len = Math.max(partsA.length, partsB.length, 3);
  for (let i = 0; i < len; i++) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function buildLatestApkDirectUrl(repo: string): string {
  const normalized = normalizeGithubRepo(repo);
  if (!normalized) return '';
  return `https://github.com/${normalized}/releases/latest/download/QRBatch-AutoClick.apk`;
}

async function checkWorkflowOutdated(repo: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${repo}/main/.github/workflows/build-apk.yml`,
      { cache: 'no-store' }
    );
    if (!res.ok) return false;
    const text = await res.text();
    const hasReleaseStep = text.includes('gh release create');
    const hasKeystoreCache = text.includes('debug.keystore');
    return !hasReleaseStep || !hasKeystoreCache;
  } catch {
    return false;
  }
}

export async function fetchLatestApkRelease(
  rawRepo: string
): Promise<{
  release: ApkReleaseInfo | null;
  status: 'found' | 'no_release' | 'invalid_repo' | 'error';
  message?: string;
  workflowOutdated?: boolean;
}> {
  const repo = normalizeGithubRepo(rawRepo);
  if (!repo) {
    return {
      release: null,
      status: 'invalid_repo',
      message: 'Nhập đúng dạng ten-tai-khoan/ten-repo (ví dụ: tonynguyenit2k/autoclick).',
    };
  }

  try {
    const [res, workflowOutdated] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
        },
      }),
      checkWorkflowOutdated(repo),
    ]);

    if (res.status === 404) {
      return {
        release: null,
        status: 'no_release',
        workflowOutdated,
        message: `Repo ${repo} chưa có bản phát hành APK (Release). Hãy đẩy gói .zip v${APK_TEMPLATE_VERSION_NAME} lên GitHub để tự động build & xuất bản file .apk.`,
      };
    }

    if (!res.ok) {
      return {
        release: null,
        status: 'error',
        workflowOutdated,
        message: `GitHub phản hồi mã ${res.status}. Vui lòng kiểm tra repo đang ở chế độ Public.`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      published_at?: string;
      body?: string;
      html_url?: string;
      assets?: Array<{
        name?: string;
        size?: number;
        browser_download_url?: string;
      }>;
    };

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset = assets.find(
      (a) =>
        typeof a.name === 'string' &&
        a.name.toLowerCase().endsWith('.apk') &&
        typeof a.browser_download_url === 'string' &&
        a.browser_download_url.startsWith('https://')
    );

    if (!apkAsset || !apkAsset.browser_download_url) {
      return {
        release: null,
        status: 'no_release',
        workflowOutdated,
        message: `Bản phát hành ${data.tag_name ?? ''} trên ${repo} chưa đính kèm tệp .apk.`,
      };
    }

    const tagName = data.tag_name ?? `v${APK_TEMPLATE_VERSION_NAME}`;
    return {
      release: {
        repo,
        tagName,
        versionName: cleanVersionString(tagName),
        downloadUrl: apkAsset.browser_download_url,
        assetName: apkAsset.name ?? 'QRBatch-AutoClick.apk',
        assetSizeBytes: Number(apkAsset.size ?? 0),
        publishedAt: data.published_at ?? '',
        releaseNotes: (data.body ?? '').trim(),
        htmlUrl: data.html_url ?? `https://github.com/${repo}/releases/latest`,
      },
      status: 'found',
      workflowOutdated,
    };
  } catch (err) {
    return {
      release: null,
      status: 'error',
      message:
        err instanceof Error
          ? `Không thể kết nối GitHub: ${err.message}`
          : 'Không thể kết nối GitHub để kiểm tra bản APK.',
    };
  }
}
