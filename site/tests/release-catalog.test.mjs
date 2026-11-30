import assert from "node:assert/strict";
import test from "node:test";
import {
  buildReleaseCatalog,
  getChannelReleases,
  getReleaseCatalog,
  mapGitHubRelease,
} from "../lib/release-catalog.ts";

const repository = "https://github.com/heitgh/Moon-browser";
const validDigest = `sha256:${"a".repeat(64)}`;

function release({
  tag = "v0.7.0-beta.1",
  publishedAt = "2026-11-15T12:00:00Z",
  prerelease = true,
  assets = [],
  ...overrides
} = {}) {
  return {
    tag_name: tag,
    name: `Moon Browser ${tag}`,
    html_url: `${repository}/releases/tag/${tag}`,
    draft: false,
    prerelease,
    published_at: publishedAt,
    assets,
    ...overrides,
  };
}

function asset(tag, name, overrides = {}) {
  return {
    name,
    browser_download_url: `${repository}/releases/download/${tag}/${name}`,
    size: 1024,
    digest: validDigest,
    ...overrides,
  };
}

test("accepts official installer URLs and keeps only safe release files", () => {
  const tag = "v0.7.0-beta.1";
  const result = mapGitHubRelease(
    release({
      tag,
      assets: [
        asset(tag, "Moon-Browser-Windows-x64-Setup.exe"),
        asset(tag, "latest.yml"),
        asset(tag, "Moon-Browser-Linux-x64.AppImage", {
          browser_download_url: `https://github.com.attacker.test/heitgh/Moon-browser/releases/download/${tag}/Moon-Browser-Linux-x64.AppImage`,
        }),
        asset("v0.6.0-alpha.7", "Moon-Browser-Linux-x64.deb"),
        asset(tag, "Moon-Browser-Windows-x64-Setup.exe", {
          browser_download_url: `${repository}/releases/download/${tag}/Moon-Browser-Windows-x64-Setup.exe?mirror=1`,
        }),
      ],
    }),
  );

  assert.ok(result);
  assert.equal(result.channel, "beta");
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].platform, "windows");
  assert.equal(result.assets[0].architecture, "x64");
  assert.equal(result.assets[0].format, "EXE");
  assert.equal(result.assets[0].digest, validDigest);
});

test("never labels demo and test builds as stable when GitHub omits prerelease metadata", () => {
  const demo = mapGitHubRelease(
    release({ tag: "v0.5.0-demo.2", prerelease: false }),
  );
  const namedTest = mapGitHubRelease(
    release({
      tag: "v1.0.0",
      name: "Moon Browser v1.0.0 - Versão teste",
      prerelease: false,
    }),
  );
  const production = mapGitHubRelease(
    release({ tag: "v1.1.0", name: "Moon Browser v1.1.0", prerelease: false }),
  );

  assert.equal(demo?.channel, "preview");
  assert.equal(namedTest?.channel, "preview");
  assert.equal(production?.channel, "stable");
});

test("rejects drafts and release pages outside the exact official repository", () => {
  assert.equal(mapGitHubRelease(release({ draft: true })), null);
  assert.equal(
    mapGitHubRelease(
      release({ html_url: "https://github.com@attacker.test/heitgh/Moon-browser/releases/tag/v0.7.0-beta.1" }),
    ),
    null,
  );
  assert.equal(
    mapGitHubRelease(
      release({ html_url: "https://github.com:444/heitgh/Moon-browser/releases/tag/v0.7.0-beta.1" }),
    ),
    null,
  );
});

test("sorts releases newest first and keeps the latest stable plus prerelease", () => {
  const catalog = buildReleaseCatalog([
    release({ tag: "v0.6.0-alpha.7", publishedAt: "2026-11-06T14:50:38Z" }),
    release({ tag: "v0.5.0", publishedAt: "2026-08-01T10:00:00Z", prerelease: false }),
    release({ tag: "v0.4.0", publishedAt: "2026-06-01T10:00:00Z", prerelease: false }),
  ]);

  assert.deepEqual(
    catalog.releases.map(({ tag }) => tag),
    ["v0.6.0-alpha.7", "v0.5.0", "v0.4.0"],
  );
  assert.deepEqual(
    getChannelReleases(catalog).map(({ tag }) => tag),
    ["v0.5.0", "v0.6.0-alpha.7"],
  );
});

test("returns the dated verified snapshot when the GitHub API is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("offline test");
  };

  try {
    const catalog = await getReleaseCatalog();
    assert.equal(catalog.source, "verified-snapshot");
    assert.equal(catalog.lastVerifiedAt, "2026-11-29");
    assert.equal(catalog.releases[0].tag, "v0.6.0-alpha.7");
    assert.ok(catalog.releases[0].assets.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
