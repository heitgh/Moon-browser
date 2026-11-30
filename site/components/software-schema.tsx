import type { ReleaseItem } from "@/lib/release-catalog";
import type { SiteCopy } from "@/lib/messages/types";

const operatingSystemNames = {
  windows: "Windows",
  linux: "Linux",
  macos: "macOS",
  mobile: "Mobile",
} as const;

export function SoftwareSchema({
  copy,
  release,
  url,
}: {
  copy: SiteCopy;
  release: ReleaseItem | undefined;
  url: string | null;
}) {
  const operatingSystem = release
    ? [...new Set(release.assets.map((asset) => operatingSystemNames[asset.platform]))]
    : [];
  const schema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Moon Browser",
    description: copy.meta.home.description,
    applicationCategory: "BrowserApplication",
    operatingSystem,
    ...(release ? { softwareVersion: release.tag } : {}),
    ...(url ? { url } : {}),
    codeRepository: "https://github.com/heitgh/Moon-browser",
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
      }}
    />
  );
}
