export const DEFAULT_APK_GITHUB_REPO = 'tonynguyenit2k/autoclick';
export const APK_TEMPLATE_VERSION_NAME = '1.10.11';
export const APK_TEMPLATE_VERSION_CODE = 32;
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
  iosDownloadUrl?: string;
  iosAssetName?: string;
  iosAssetSizeBytes?: number;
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

export function buildLatestIpaDirectUrl(repo: string): string {
  const normalized = normalizeGithubRepo(repo);
  if (!normalized) return '';
  return `https://github.com/${normalized}/releases/latest/download/QRBatch-iOS-Keyboard.ipa`;
}

const RELEASE_CACHE_PREFIX = 'qrbatch_gh_release_cache_v1:';
const AUTO_CHECK_TTL_MS = 2 * 60 * 1000;

interface CachedReleaseEntry {
  savedAt: number;
  release: ApkReleaseInfo;
  workflowOutdated: boolean;
}

function readCachedRelease(repo: string): CachedReleaseEntry | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${RELEASE_CACHE_PREFIX}${repo}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedReleaseEntry>;
    if (
      parsed &&
      typeof parsed.savedAt === 'number' &&
      parsed.release &&
      typeof parsed.release.downloadUrl === 'string' &&
      parsed.release.downloadUrl.startsWith('https://')
    ) {
      return {
        savedAt: parsed.savedAt,
        release: parsed.release,
        workflowOutdated: Boolean(parsed.workflowOutdated),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedRelease(
  repo: string,
  release: ApkReleaseInfo,
  workflowOutdated: boolean
): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const entry: CachedReleaseEntry = {
      savedAt: Date.now(),
      release,
      workflowOutdated,
    };
    localStorage.setItem(`${RELEASE_CACHE_PREFIX}${repo}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchRawFileFromRepo(
  repo: string,
  filePath: string
): Promise<string | null> {
  for (const branch of ['main', 'master']) {
    try {
      const res = await fetch(
        `https://raw.githubusercontent.com/${repo}/${branch}/${filePath}?t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        return await res.text();
      }
    } catch {
      // Try next branch
    }
  }
  return null;
}

async function checkWorkflowOutdated(repo: string): Promise<boolean> {
  const text = await fetchRawFileFromRepo(repo, '.github/workflows/build-apk.yml');
  if (!text) return false;
  const hasReleaseStep = text.includes('gh release create');
  const hasStableSigning =
    text.includes('qrbatch-debug') || text.includes('debug.keystore');
  return !hasReleaseStep || !hasStableSigning;
}

async function fetchFallbackReleaseViaRaw(
  repo: string,
  workflowOutdated: boolean,
  cached: CachedReleaseEntry | null
): Promise<ApkReleaseInfo | null> {
  const gradleText = await fetchRawFileFromRepo(repo, 'app/build.gradle.kts');
  const match = gradleText?.match(/versionName\s*=\s*"([^"]+)"/);
  const parsedVersion = match?.[1] ? cleanVersionString(match[1]) : '';

  if (!parsedVersion && !cached) {
    return null;
  }

  const versionName = parsedVersion || cached!.release.versionName;
  const tagName = `v${versionName}`;
  const matchesCached =
    cached !== null &&
    compareSemver(cached.release.versionName, versionName) === 0;

  const hasIosRelease =
    compareSemver(versionName, '1.9.7') >= 0 ||
    Boolean(matchesCached && cached?.release.iosDownloadUrl);

  return {
    repo,
    tagName,
    versionName,
    downloadUrl: buildLatestApkDirectUrl(repo),
    assetName: 'QRBatch-AutoClick.apk',
    assetSizeBytes: matchesCached ? cached!.release.assetSizeBytes : 0,
    iosDownloadUrl: hasIosRelease
      ? (matchesCached && cached?.release.iosDownloadUrl) || buildLatestIpaDirectUrl(repo)
      : undefined,
    iosAssetName: hasIosRelease
      ? (matchesCached && cached?.release.iosAssetName) || 'QRBatch-iOS-Keyboard.ipa'
      : undefined,
    iosAssetSizeBytes: matchesCached ? cached!.release.iosAssetSizeBytes : 0,
    publishedAt: matchesCached ? cached!.release.publishedAt : '',
    releaseNotes: matchesCached
      ? cached!.release.releaseNotes
      : workflowOutdated
        ? ''
        : 'Đang dùng liên kết tải trực tiếp (GitHub API tạm giới hạn lượt gọi theo IP).',
    htmlUrl: `https://github.com/${repo}/releases/latest`,
  };
}

export async function fetchLatestApkRelease(
  rawRepo: string,
  options?: { force?: boolean }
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

  const cached = readCachedRelease(repo);
  if (
    !options?.force &&
    cached &&
    Date.now() - cached.savedAt < AUTO_CHECK_TTL_MS
  ) {
    return {
      release: cached.release,
      status: 'found',
      workflowOutdated: cached.workflowOutdated,
    };
  }

  const workflowOutdated = await checkWorkflowOutdated(repo);

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });

    if (res.status === 404) {
      return {
        release: null,
        status: 'no_release',
        workflowOutdated,
        message: `Repo ${repo} chưa có bản phát hành APK (Release). Hãy đẩy gói .zip v${APK_TEMPLATE_VERSION_NAME} lên GitHub để tự động build & xuất bản file .apk.`,
      };
    }

    if (res.status === 403 || res.status === 429) {
      const fallbackRelease = await fetchFallbackReleaseViaRaw(
        repo,
        workflowOutdated,
        cached
      );
      if (fallbackRelease && !workflowOutdated) {
        writeCachedRelease(repo, fallbackRelease, workflowOutdated);
        return {
          release: fallbackRelease,
          status: 'found',
          workflowOutdated,
        };
      }
      if (cached) {
        return {
          release: cached.release,
          status: 'found',
          workflowOutdated,
        };
      }
      return {
        release: fallbackRelease,
        status: fallbackRelease ? 'found' : 'error',
        workflowOutdated,
        message: fallbackRelease
          ? undefined
          : 'GitHub tạm giới hạn lượt gọi API theo IP (HTTP 403). Vui lòng kiểm tra repo đang ở chế độ Public hoặc thử lại sau vài phút.',
      };
    }

    if (!res.ok) {
      if (cached) {
        return {
          release: cached.release,
          status: 'found',
          workflowOutdated,
        };
      }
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

    const ipaAsset = assets.find(
      (a) =>
        typeof a.name === 'string' &&
        a.name.toLowerCase().endsWith('.ipa') &&
        typeof a.browser_download_url === 'string' &&
        a.browser_download_url.startsWith('https://')
    );

    const tagName = data.tag_name ?? `v${APK_TEMPLATE_VERSION_NAME}`;
    const release: ApkReleaseInfo = {
      repo,
      tagName,
      versionName: cleanVersionString(tagName),
      downloadUrl: apkAsset.browser_download_url,
      assetName: apkAsset.name ?? 'QRBatch-AutoClick.apk',
      assetSizeBytes: Number(apkAsset.size ?? 0),
      iosDownloadUrl: ipaAsset?.browser_download_url,
      iosAssetName: ipaAsset?.name,
      iosAssetSizeBytes: ipaAsset ? Number(ipaAsset.size ?? 0) : undefined,
      publishedAt: data.published_at ?? '',
      releaseNotes: (data.body ?? '').trim(),
      htmlUrl: data.html_url ?? `https://github.com/${repo}/releases/latest`,
    };
    writeCachedRelease(repo, release, workflowOutdated);

    return {
      release,
      status: 'found',
      workflowOutdated,
    };
  } catch (err) {
    const fallbackRelease = await fetchFallbackReleaseViaRaw(
      repo,
      workflowOutdated,
      cached
    );
    if (fallbackRelease) {
      return {
        release: fallbackRelease,
        status: 'found',
        workflowOutdated,
      };
    }
    return {
      release: null,
      status: 'error',
      workflowOutdated,
      message:
        err instanceof Error
          ? `Không thể kết nối GitHub: ${err.message}`
          : 'Không thể kết nối GitHub để kiểm tra bản APK.',
    };
  }
}
