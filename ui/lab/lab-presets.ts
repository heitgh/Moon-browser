import type { CustomizationConfig, LayoutSettings } from "../customization/customization-schema.js";
import type { CustomizationStore } from "../customization/customization-store.js";

type LabLayout = Pick<LayoutSettings, "density"> & {
  readonly tabs: LayoutSettings["tabs"]["position"];
};

export const LAB_PRESETS = {
  minimal: { label: "Minimalista", description: "Abas no topo, barra compacta e foco na busca.", layout: { density: "compact", tabs: "top" } },
  classic: { label: "Moon clássico", description: "Abas no topo e controles com mais espaço, com o visual tradicional do Moon.", layout: { density: "comfortable", tabs: "top" } },
  focus: { label: "Foco", description: "Abas verticais à esquerda e uma barra compacta para leitura e trabalho.", layout: { density: "compact", tabs: "left" } },
  gamer: { label: "Gamer", description: "Abas no topo, controles espaçosos e contornos de destaque inspirados em painéis de jogos.", layout: { density: "comfortable", tabs: "top" } },
  custom: { label: "Personalizado", description: "Mantém o layout atual. Escolha o que mudar no Moon Studio.", layout: null }
} as const satisfies Record<string, { readonly label: string; readonly description: string; readonly layout: LabLayout | null }>;

export type LabPreset = keyof typeof LAB_PRESETS;
export const DEFAULT_LAB_PRESET: LabPreset = "minimal";
export interface LabLayoutChange {
  readonly scope: string;
  readonly before: LabLayout;
  readonly after: LabLayout;
}

export interface LabPresetLayout {
  apply(preset: LabPreset): Promise<LabLayoutChange | null>;
  undo(change: LabLayoutChange): Promise<void>;
}

export function isLabPreset(value: unknown): value is LabPreset {
  return typeof value === "string" && Object.hasOwn(LAB_PRESETS, value);
}

function isLabLayout(value: unknown): value is LabLayout {
  if (!value || typeof value !== "object") return false;
  const { density, tabs } = value as Partial<LabLayout>;
  return (density === "compact" || density === "comfortable" || density === "touch" || density === "custom")
    && (tabs === "top" || tabs === "left" || tabs === "right");
}

export function isLabLayoutChange(value: unknown): value is LabLayoutChange {
  if (!value || typeof value !== "object") return false;
  const change = value as Partial<LabLayoutChange>;
  return typeof change.scope === "string" && change.scope.length <= 256 && isLabLayout(change.before) && isLabLayout(change.after);
}

export function createLabPresetLayout(store: CustomizationStore, ready: () => boolean): LabPresetLayout {
  let pending = false;
  const scope = () => store.document.scope === "workspace" && store.workspaceId
    ? `workspace:${store.workspaceId}`
    : "global";
  const snapshot = (): LabLayout => {
    const { layout } = store.config;
    return { density: layout.density, tabs: layout.tabs.position };
  };
  const same = (left: LabLayout, right: LabLayout) => left.density === right.density && left.tabs === right.tabs;

  const assertAvailable = () => {
    if (!ready()) throw new Error("Aguarde o carregamento da personalização do perfil.");
    if (pending || store.previewing) throw new Error("Conclua a edição no Moon Studio ou na Home antes de trocar o layout.");
  };

  const update = async (next: LabLayout): Promise<void> => {
    pending = true;
    store.beginPreview();
    try {
      const updated = store.update(config => {
        (config as { layout: CustomizationConfig["layout"] }).layout = {
          ...config.layout, density: next.density, tabs: { ...config.layout.tabs, position: next.tabs }
        };
      });
      if (!updated || !(await store.applyPreview())) throw new Error(store.lastError || "Não foi possível gravar o layout.");
    } finally {
      if (store.previewing) store.cancelPreview();
      pending = false;
    }
  };

  return {
    async apply(preset) {
      const next: LabLayout | null = LAB_PRESETS[preset].layout;
      if (!next) return null;
      assertAvailable();
      const before = snapshot();
      if (same(before, next)) return null;
      const target = scope();
      await update(next);
      return { scope: target, before, after: next };
    },
    async undo(change) {
      assertAvailable();
      if (scope() !== change.scope) throw new Error("Volte ao escopo em que o preset foi aplicado para desfazer.");
      const current = snapshot();
      const next: LabLayout = {
        density: current.density === change.after.density ? change.before.density : current.density,
        tabs: current.tabs === change.after.tabs ? change.before.tabs : current.tabs
      };
      if (!same(current, next)) await update(next);
    }
  };
}
