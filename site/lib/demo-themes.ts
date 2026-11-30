import type { MoonThemeTokens } from "../../packages/theme-contract/types";

export const demoThemes = [
  {
    id: "aurora",
    wallpaperUrl: "/wallpapers/aurora.svg",
    tokens: {
      colors: {
        accent: "#8b5cf6",
        background: "#0b1020",
        surface: "#151b2a",
        surfaceElevated: "#20283a",
        text: "#f5f3ff",
        textMuted: "#b4b1c4",
        border: "#343048",
        toolbar: "#101521",
        tabs: "#141927",
        sidebar: "#101521",
        home: "#0b1020",
        content: "#151b2a",
        selection: "#5430a6",
      },
      wallpaper: {
        asset: "wallpapers/aurora.svg",
        kind: "image",
        fit: "cover",
        position: "center",
        repeat: false,
      },
    },
  },
  {
    id: "eclipse",
    wallpaperUrl: "/wallpapers/eclipse.svg",
    tokens: {
      colors: {
        accent: "#f1a85a",
        background: "#17121a",
        surface: "#211a24",
        surfaceElevated: "#302432",
        text: "#fff7ed",
        textMuted: "#c7b7aa",
        border: "#4b3540",
        toolbar: "#1c151e",
        tabs: "#241b25",
        sidebar: "#1c151e",
        home: "#17121a",
        content: "#211a24",
        selection: "#754734",
      },
      wallpaper: {
        asset: "wallpapers/eclipse.svg",
        kind: "image",
        fit: "cover",
        position: "center",
        repeat: false,
      },
    },
  },
  {
    id: "horizon",
    wallpaperUrl: "/wallpapers/horizon.svg",
    tokens: {
      colors: {
        accent: "#58b5c5",
        background: "#0c171b",
        surface: "#122126",
        surfaceElevated: "#1a2d32",
        text: "#eefbfc",
        textMuted: "#a8c1c5",
        border: "#2c464b",
        toolbar: "#0e1b20",
        tabs: "#132329",
        sidebar: "#0e1b20",
        home: "#0c171b",
        content: "#122126",
        selection: "#24505a",
      },
      wallpaper: {
        asset: "wallpapers/horizon.svg",
        kind: "image",
        fit: "cover",
        position: "center",
        repeat: false,
      },
    },
  },
  {
    id: "nebula",
    wallpaperUrl: "/wallpapers/nebula.svg",
    tokens: {
      colors: {
        accent: "#8da8ff",
        background: "#0d1321",
        surface: "#161e31",
        surfaceElevated: "#222d43",
        text: "#f0f4ff",
        textMuted: "#b1bdd5",
        border: "#35415a",
        toolbar: "#111827",
        tabs: "#182034",
        sidebar: "#111827",
        home: "#0d1321",
        content: "#161e31",
        selection: "#344d83",
      },
      wallpaper: {
        asset: "wallpapers/nebula.svg",
        kind: "image",
        fit: "cover",
        position: "center",
        repeat: false,
      },
    },
  },
] satisfies Array<{
  id: string;
  wallpaperUrl: string;
  tokens: MoonThemeTokens;
}>;

export type DemoThemeId = (typeof demoThemes)[number]["id"];
