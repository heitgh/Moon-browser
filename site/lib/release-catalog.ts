export type ReleaseChannel = "stable" | "alpha" | "beta" | "preview";
export type ReleasePlatform = "windows" | "linux" | "macos" | "mobile";
export type ReleaseArchitecture = "ARM64" | "x64" | "x86" | "unspecified";
export type ReleaseSource = "github-api" | "verified-snapshot";

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
  digest: string | null;
  platform: ReleasePlatform;
  architecture: ReleaseArchitecture;
  format: string;
}

export interface ChecksumAsset {
  name: string;
  url: string;
  digest: string | null;
}

export interface ReleaseItem {
  tag: string;
  title: string;
  channel: ReleaseChannel;
  publishedAt: string | null;
  notesUrl: string;
  assets: ReleaseAsset[];
  checksums: ChecksumAsset[];
}

export interface ReleaseCatalog {
  source: ReleaseSource;
  lastVerifiedAt: string;
  releases: ReleaseItem[];
}

const REPOSITORY = "heitgh/Moon-browser";
const RELEASE_API = `https://api.github.com/repos/${REPOSITORY}/releases?per_page=30`;
const SNAPSHOT_VERIFIED_AT = "2026-11-29";
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/i;
const SNAPSHOT_RELEASE: ReleaseItem = {
  tag: "v0.6.0-alpha.7",
  title: "Moon Browser v0.6.0-alpha.7",
  channel: "alpha",
  publishedAt: "2026-11-06T14:50:38Z",
  notesUrl: "https://github.com/heitgh/Moon-browser/releases/tag/v0.6.0-alpha.7",
  assets: [
    {
      name: "Moon-Browser-0.6.0-alpha.7-Linux-x64.AppImage",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/Moon-Browser-0.6.0-alpha.7-Linux-x64.AppImage",
      size: 147645875,
      digest: "sha256:9e86879031ff90ff2ae0204eb380e2d5207d7525cc5acab60935c6a4a108ca3c",
      platform: "linux",
      architecture: "x64",
      format: "AppImage",
    },
    {
      name: "Moon-Browser-0.6.0-alpha.7-Linux-x64.deb",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/Moon-Browser-0.6.0-alpha.7-Linux-x64.deb",
      size: 118792792,
      digest: "sha256:df0d83244090c131b30c8a7301a724664943db87b49f0ca8f5118f096f598daa",
      platform: "linux",
      architecture: "x64",
      format: "DEB",
    },
    {
      name: "Moon-Browser-0.6.0-alpha.7-Linux-x64.pacman",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/Moon-Browser-0.6.0-alpha.7-Linux-x64.pacman",
      size: 109242948,
      digest: "sha256:d40f0d42bb67fe18ef2bf70d24e52cbcc275b4bb4f018f8e8475dbe55a275fc3",
      platform: "linux",
      architecture: "x64",
      format: "pacman",
    },
    {
      name: "Moon-Browser-0.6.0-alpha.7-Linux-x64.rpm",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/Moon-Browser-0.6.0-alpha.7-Linux-x64.rpm",
      size: 106747333,
      digest: "sha256:bb92038dab115308c429c41ab04d13ae7f14ab92bcb7cccc0c838bc063c3429f",
      platform: "linux",
      architecture: "x64",
      format: "RPM",
    },
    {
      name: "Moon-Browser-0.6.0-alpha.7-Windows-x64-Portable.exe",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/Moon-Browser-0.6.0-alpha.7-Windows-x64-Portable.exe",
      size: 129737367,
      digest: "sha256:165ed7495c2de8360bbd1b11ce33023969e125c1e2fc984650273d3eecce25b5",
      platform: "windows",
      architecture: "x64",
      format: "EXE portátil",
    },
    {
      name: "Moon-Browser-0.6.0-alpha.7-Windows-x64-Setup.exe",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/Moon-Browser-0.6.0-alpha.7-Windows-x64-Setup.exe",
      size: 129975498,
      digest: "sha256:d0a5f11314ee15eb694c79cd8c9cf59bc61ab727157adea919163f8330520970",
      platform: "windows",
      architecture: "x64",
      format: "Instalador EXE",
    },
  ],
  checksums: [
    {
      name: "SHA256SUMS-linux.txt",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/SHA256SUMS-linux.txt",
      digest: "sha256:31b1550b0d9ef525e4c86f71ae5c1f14d2280292e3382690fbf525936da84e73",
    },
    {
      name: "SHA256SUMS-windows.txt",
      url: "https://github.com/heitgh/Moon-browser/releases/download/v0.6.0-alpha.7/SHA256SUMS-windows.txt",
      digest: "sha256:37cdd9be2d0dd89f34ce0d2653b6958cc95c4adaf9ba8de2181a7c7b31a95a5c",
    },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOfficialReleaseUrl(value: unknown, tag: string): value is string {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);
    const segments = url.pathname.split("/");
    return (
      url.protocol === "https:" &&
      url.hostname === "github.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      segments.length === 7 &&
      segments[1] === "heitgh" &&
      segments[2] === "Moon-browser" &&
      segments[3] === "releases" &&
      segments[4] === "download" &&
      decodeURIComponent(segments[5]) === tag &&
      segments[6].length > 0
    );
  } catch {
    return false;
  }
}

function releasePageUrl(value: unknown, tag: string): string | null {
  if (typeof value !== "string") return null;

  try {
    const url = new URL(value);
    const segments = url.pathname.split("/");
    if (
      url.protocol === "https:" &&
      url.hostname === "github.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      segments.length === 6 &&
      segments[1] === "heitgh" &&
      segments[2] === "Moon-browser" &&
      segments[3] === "releases" &&
      segments[4] === "tag" &&
      decodeURIComponent(segments[5]) === tag &&
      !url.search &&
      !url.hash
    ) {
      return url.toString();
    }
  } catch {
    return null;
  }

  return null;
}

function inferChannel(
  tag: string,
  prerelease: boolean,
  title: string,
): ReleaseChannel {
  const metadata = `${tag} ${title}`.toLowerCase();
  if (metadata.includes("alpha")) return "alpha";
  if (metadata.includes("beta")) return "beta";
  const hasTestMarker = /(^|[^a-z0-9])(demo|test|teste|preview|rc)([^a-z0-9]|$)/.test(metadata);
  if (prerelease || hasTestMarker) {
    return "preview";
  }
  return "stable";
}

function inferPlatform(name: string): ReleasePlatform | null {
  const lowered = name.toLowerCase();
  if (/android|ios|\.apk$|\.aab$|\.ipa$/.test(lowered)) return "mobile";
  if (/macos|darwin|(^|[-_.])mac([-_.]|$)|\.dmg$|\.pkg$/.test(lowered)) {
    return "macos";
  }
  if (/windows|(^|[-_.])win([-_.]|$)|\.exe$|\.msi$/.test(lowered)) {
    return "windows";
  }
  if (/linux|\.appimage$|\.deb$|\.rpm$|\.pacman$/.test(lowered)) {
    return "linux";
  }
  return null;
}

function inferArchitecture(name: string): ReleaseArchitecture {
  const lowered = name.toLowerCase();
  if (/arm64|aarch64/.test(lowered)) return "ARM64";
  if (/x64|x86_64|amd64/.test(lowered)) return "x64";
  if (/x86|i386|i686/.test(lowered)) return "x86";
  return "unspecified";
}

function inferFormat(name: string): string {
  const extension = name.match(/\.([a-z0-9.]+)$/i)?.[1] ?? "Arquivo";
  return extension.replaceAll(".", " ").toUpperCase();
}

function normalizeDigest(value: unknown): string | null {
  return typeof value === "string" && HASH_PATTERN.test(value)
    ? value.toLowerCase()
    : null;
}

function mapAsset(value: unknown, tag: string): ReleaseAsset | null {
  if (!isRecord(value) || !isOfficialReleaseUrl(value.browser_download_url, tag)) {
    return null;
  }

  const name = typeof value.name === "string" ? value.name : "";
  const platform = inferPlatform(name);
  const size = typeof value.size === "number" && value.size > 0 ? value.size : 0;

  const installFile = /\.(?:appimage|deb|rpm|pacman|exe|msi|dmg|pkg|apk|aab|ipa|zip|tar\.(?:gz|xz|zst))$/i.test(name);
  if (!name || !platform || !installFile || size === 0) return null;

  return {
    name,
    url: value.browser_download_url,
    size,
    digest: normalizeDigest(value.digest),
    platform,
    architecture: inferArchitecture(name),
    format: inferFormat(name),
  };
}

function mapChecksum(value: unknown, tag: string): ChecksumAsset | null {
  if (!isRecord(value) || !isOfficialReleaseUrl(value.browser_download_url, tag)) {
    return null;
  }

  const name = typeof value.name === "string" ? value.name : "";
  if (!/^SHA256SUMS(?:-[a-z0-9]+)?\.txt$/i.test(name)) return null;

  return {
    name,
    url: value.browser_download_url,
    digest: normalizeDigest(value.digest),
  };
}

export function mapGitHubRelease(value: unknown): ReleaseItem | null {
  if (!isRecord(value) || value.draft === true) return null;

  const tag = typeof value.tag_name === "string" ? value.tag_name : "";
  const notesUrl = releasePageUrl(value.html_url, tag);
  if (!tag || !notesUrl) return null;

  const rawAssets = Array.isArray(value.assets) ? value.assets : [];
  const assets = rawAssets
    .map((asset) => mapAsset(asset, tag))
    .filter((asset): asset is ReleaseAsset => asset !== null);
  const checksums = rawAssets
    .map((asset) => mapChecksum(asset, tag))
    .filter((asset): asset is ChecksumAsset => asset !== null);
  const publishedAt =
    typeof value.published_at === "string" &&
    !Number.isNaN(Date.parse(value.published_at))
      ? value.published_at
      : null;

  const title = typeof value.name === "string" && value.name.trim() ? value.name : tag;

  return {
    tag,
    title,
    channel: inferChannel(tag, value.prerelease === true, title),
    publishedAt,
    notesUrl,
    assets,
    checksums,
  };
}

function sortNewestFirst(releases: ReleaseItem[]): ReleaseItem[] {
  return [...releases].sort((left, right) => {
    const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
    const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
    return rightTime - leftTime;
  });
}

export function buildReleaseCatalog(values: unknown[]): ReleaseCatalog {
  const releases = sortNewestFirst(
    values
      .map(mapGitHubRelease)
      .filter((release): release is ReleaseItem => release !== null),
  );

  return {
    source: "github-api",
    lastVerifiedAt: new Date().toISOString(),
    releases,
  };
}

export function getChannelReleases(catalog: ReleaseCatalog): ReleaseItem[] {
  const stable = catalog.releases.find((release) => release.channel === "stable");
  const preview = catalog.releases.find((release) => release.channel !== "stable");
  return stable && preview && stable.tag !== preview.tag
    ? [stable, preview]
    : stable
      ? [stable]
      : preview
        ? [preview]
        : [];
}

export async function getReleaseCatalog(): Promise<ReleaseCatalog> {
  try {
    const response = await fetch(RELEASE_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(7000),
    });

    if (!response.ok) throw new Error(`GitHub Releases respondeu ${response.status}`);

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) throw new Error("Formato de releases inválido");
    const catalog = buildReleaseCatalog(payload);
    if (payload.length > 0 && catalog.releases.length === 0) {
      throw new Error("Nenhuma release passou pela validação de origem");
    }

    return catalog;
  } catch {
    return {
      source: "verified-snapshot",
      lastVerifiedAt: SNAPSHOT_VERIFIED_AT,
      releases: [SNAPSHOT_RELEASE],
    };
  }
}

export function formatFileSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const mebibytes = bytes / 1024 ** 2;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mebibytes)} MiB`;
}

export function formatReleaseDate(value: string | null, locale: string): string {
  if (!value) return "";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}
