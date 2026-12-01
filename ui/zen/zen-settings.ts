export interface ZenGlanceSettings {
  readonly enabled: boolean;
  readonly edgePx: number;
  readonly revealMs: number;
  readonly hideMs: number;
}

export interface ZenSettings {
  readonly hideToolbar: boolean;
  readonly hideSidebar: boolean;
  readonly dimInactive: boolean;
  readonly enterFullscreen: boolean;
  readonly escapeToExit: boolean;
  readonly glance: ZenGlanceSettings;
  readonly compactMode: boolean;
}

export const DEFAULT_ZEN_SETTINGS: ZenSettings = {
  hideToolbar: true,
  hideSidebar: true,
  dimInactive: false,
  enterFullscreen: false,
  escapeToExit: true,
  glance: { enabled: true, edgePx: 8, revealMs: 150, hideMs: 400 },
  compactMode: false,
};
