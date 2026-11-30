import type { DemoThemeId } from "@/lib/demo-themes";
import type { PageKey } from "@/lib/i18n";
import type { ReleasePlatform } from "@/lib/release-catalog";

export interface FeatureCardCopy {
  id: string;
  title: string;
  body: string;
  status: string;
}

export interface LegalSectionCopy {
  title: string;
  body: string;
}

export interface SiteCopy {
  meta: Record<PageKey, { title: string; description: string }>;
  nav: {
    primary: string;
    features: string;
    downloads: string;
    releases: string;
    about: string;
    contribute: string;
    help: string;
    account: string;
    menu: string;
    skip: string;
    language: string;
  };
  accessibility: {
    label: string;
    appearance: string;
    modes: Record<"system" | "dark" | "light" | "contrast", string>;
    textSize: string;
    decreaseText: string;
    increaseText: string;
    currentSize: string;
    reduceMotion: string;
    motionReduced: string;
    reset: string;
    settings: string;
  };
  common: {
    readMore: string;
    repository: string;
    official: string;
    experimental: string;
    latestPublicRelease: string;
    released: string;
    source: string;
    backToTop: string;
    notFoundTitle: string;
    notFoundBody: string;
    notFoundAction: string;
  };
  home: {
    eyebrow: string;
    title: string;
    lead: string;
    primaryAction: string;
    secondaryAction: string;
    captureAlt: string;
    captureCaption: string;
    releaseLabel: string;
    releaseUnavailable: string;
    featuresEyebrow: string;
    featuresTitle: string;
    featureCards: FeatureCardCopy[];
    demoEyebrow: string;
    demoTitle: string;
    demoBody: string;
    demoAccessibleName: string;
    demoPaletteNames: Record<DemoThemeId, string>;
    demoSelected: string;
    demoReset: string;
    demoPreviewOnly: string;
    demoWindow: {
      newTab: string;
      workspaceGroup: string;
      researchWorkspace: string;
      studyWorkspace: string;
      projectsWorkspace: string;
      addressPlaceholder: string;
      go: string;
      greeting: string;
      shortcuts: [string, string, string];
    };
    captureNote: string;
    limitsTitle: string;
    limits: string[];
    closeTitle: string;
    closeBody: string;
  };
  features: {
    title: string;
    intro: string;
    workspacesTitle: string;
    workspacesBody: string;
    customizationTitle: string;
    customizationBody: string;
    researchTitle: string;
    researchBody: string;
    screenshotHomeAlt: string;
    screenshotSettingsAlt: string;
    screenshotResearchAlt: string;
    captureNote: string;
    nextAction: string;
  };
  downloads: {
    title: string;
    intro: string;
    chooseRelease: string;
    selectionUrlNote: string;
    loadingSelection: string;
    stable: string;
    alpha: string;
    beta: string;
    preview: string;
    alphaNotice: string;
    signatureNotice: string;
    sourceApi: string;
    sourceSnapshot: string;
    snapshotDate: string;
    apiRefresh: string;
    platforms: Record<ReleasePlatform, string>;
    noBuild: string;
    downloadFile: string;
    architecture: string;
    unknownArchitecture: string;
    fileSize: string;
    fileFormat: string;
    sha256: string;
    digestUnavailable: string;
    digestDisclaimer: string;
    checksumFiles: string;
    olderReleases: string;
    releaseNotes: string;
    emptyCatalog: string;
  };
  releases: {
    title: string;
    intro: string;
    noAssets: string;
    fileCount: string;
    notesAction: string;
    sourceNote: string;
  };
  about: {
    title: string;
    intro: string;
    projectTitle: string;
    projectBody: string;
    technologyTitle: string;
    technologyBody: string;
    licenseTitle: string;
    licenseBody: string;
    legalNote: string;
  };
  contribute: {
    title: string;
    intro: string;
    codeTitle: string;
    codeBody: string;
    translationTitle: string;
    translationBody: string;
    reportTitle: string;
    reportBody: string;
    noFundraising: string;
    contributingAction: string;
    issuesAction: string;
  };
  help: {
    title: string;
    intro: string;
    installTitle: string;
    installBody: string;
    safetyTitle: string;
    safetyBody: string;
    bugTitle: string;
    bugBody: string;
    securityTitle: string;
    securityBody: string;
    noHelpdesk: string;
    downloadsAction: string;
  };
  legal: Record<"privacy" | "terms" | "cookies" | "licenses" | "brand", {
    title: string;
    intro: string;
    reviewNote: string;
    sections: LegalSectionCopy[];
  }>;
  footer: {
    tagline: string;
    project: string;
    resources: string;
    legal: string;
    rights: string;
    license: string;
    github: string;
  };
}
