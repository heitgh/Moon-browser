import type { PrivacyService } from "./privacy-service.js";
import type { Session } from "electron";
import { app } from "electron";
import { ElectronBlocker } from "@ghostery/adblocker-electron";
import fetch from "cross-fetch";
import { join } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import type { WindowManager } from "../main/window-manager.js";
import type { SessionRequestPipeline } from "../security/session-request-pipeline.js";
import { shouldBypassContentBlocking } from "../browser/compatibility-policy.js";
import { GHOSTERY_RULES_COMMIT, pinnedGhosteryRulesUrl } from "./adblock-rules-source.js";

/**
 * `idle` = proteção ligada, motor ainda não carregado e **nada carregando**.
 * Sem esse estado, "loading" ficaria eterno quando o usuário não navega, e a UI
 * diria "carregando" sem nada carregar — além de manter o botão desabilitado.
 */
export type AdblockPhase = "idle" | "loading" | "active" | "disabled" | "failed";
export interface AdblockStatus {
  readonly phase: AdblockPhase;
  readonly enabled: boolean;
  readonly blockedCount: number;
  readonly error?: string;
}

export class ElectronAdblockService {
  #blocker: ElectronBlocker | undefined;
  #loading: Promise<void> | undefined;
  #networkAllowed = false;
  readonly #blockedCounts = new Map<string, number>();
  #phase: AdblockPhase = "idle";
  #error: string | undefined;

  constructor(readonly windows: WindowManager, pipeline: SessionRequestPipeline, readonly privacy: PrivacyService) {
    pipeline.register({
      id: "adblock",
      beforeRequest: (details, session) => this.#beforeRequest(details, session),
      headersReceived: (details, session) => this.#headersReceived(details, session)
    });
  }

  /**
   * Abrir o navegador **não** é consentimento para tráfego a terceiro.
   *
   * Antes isto baixava as listas de `raw.githubusercontent.com` na subida do
   * app, sem olhar `trackerProtection`: o Moon contatava um terceiro ao abrir,
   * mesmo com a proteção desligada e antes de o usuário navegar em nada (A4).
   * Agora libera a rede e tenta carregar **só do cache em disco**. Ler um
   * arquivo local não é tráfego a terceiro, então não há motivo de
   * consentimento para adiar isso: se o `.bin` já existe, o motor fica pronto
   * na subida, com zero rede, e nenhuma requisição escapa do filtro. O
   * download fica para `#ensureBlocker`, e só no caso sem cache.
   *
   * Liberar a rede aqui preserva uma garantia que existia: `main.ts` só chama
   * este método quando não é teste offline (`MOON_TEST_OFFLINE`). Se a
   * liberação não morasse neste método, a carga preguiçosa passaria a furar
   * esse guarda e o E2E voltaria a tocar a rede.
   */
  async initialize(): Promise<void> {
    this.#networkAllowed = true;
    await this.#load(false);
  }

  /**
   * Carrega o motor na primeira requisição que a proteção realmente filtraria.
   * Uma vez só: o `#loading` guarda a carga em andamento para três requisições
   * simultâneas não virarem três downloads. Com o cache em disco já escrito,
   * nem há rede.
   */
  #ensureBlocker(): void {
    if (!this.#networkAllowed || this.#blocker || this.#loading) return;
    this.#phase = "loading";
    this.#loading = this.#load(true);
  }

  /**
   * `allowNetwork` falso carrega **apenas** do cache em disco: o `fetch` que a
   * dependência recebe recusa, então ou o `.bin` serve, ou a carga falha sem
   * tocar a rede. Falhar assim não é erro — é só "ainda não temos listas", e o
   * estado volta para `idle` à espera da primeira navegação.
   */
  async #load(allowNetwork: boolean): Promise<void> {
    try {
      const cachePath = join(app.getPath("userData"), `adblock-engine-${GHOSTERY_RULES_COMMIT.slice(0, 12)}.bin`);
      this.#blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(
        url => allowNetwork
          ? fetch(pinnedGhosteryRulesUrl(url))
          : Promise.reject(new Error("Listas de filtro só são baixadas quando a proteção é usada.")),
        { path: cachePath, read: readFile, write: writeFile }
      );
      this.#phase = "active";
      this.#error = undefined;
    } catch (error) {
      if (allowNetwork) {
        this.#phase = "failed";
        this.#error = error instanceof Error ? error.message : String(error);
        console.error("Moon AdBlock failed to initialize", error);
      } else {
        this.#phase = "idle";
      }
      // Liberar a carga permite nova tentativa na requisição seguinte. Sem isto,
      // uma única falha de rede deixaria o AdBlock morto até reiniciar o app.
      this.#loading = undefined;
    }
    this.#broadcast();
  }

  refresh(): void { this.#broadcast(); }

  status(profileId: string): AdblockStatus {
    const enabled = this.privacy.settings(profileId).trackerProtection;
    return {
      phase: enabled ? this.#phase : "disabled",
      enabled,
      blockedCount: this.#blockedCounts.get(profileId) ?? 0,
      ...(this.#error ? { error: this.#error } : {})
    };
  }

  #beforeRequest(details: Electron.OnBeforeRequestListenerDetails, session: Session): Promise<Electron.CallbackResponse> | undefined {
    // A ordem importa. Só se pede o motor depois de confirmar que esta
    // requisição seria filtrada; olhar o blocker primeiro dispararia download
    // com a proteção desligada, que é exatamente o defeito corrigido (A4).
    if (!this.privacy.blocksTrackers(session, details) || shouldBypassContentBlocking(details)) return undefined;
    const blocker = this.#blocker;
    // Falha aberta enquanto carrega, como já acontecia na janela de subida: a
    // primeira requisição não fica pendurada esperando o download das listas.
    if (!blocker) { this.#ensureBlocker(); return undefined; }
    return new Promise(resolve => blocker.onBeforeRequest(details, result => {
      const owner = this.privacy.persistentOwner(session);
      if (result.cancel && owner) {
        this.#blockedCounts.set(owner, (this.#blockedCounts.get(owner) ?? 0) + 1);
        this.#broadcast();
      }
      resolve(result);
    }));
  }

  #headersReceived(details: Electron.OnHeadersReceivedListenerDetails, session: Session): Promise<Electron.HeadersReceivedResponse> | undefined {
    if (!this.privacy.blocksTrackers(session, details)) return undefined;
    const blocker = this.#blocker;
    if (!blocker) { this.#ensureBlocker(); return undefined; }
    return new Promise(resolve => blocker.onHeadersReceived(details, resolve));
  }

  #broadcast(): void {
    for (const window of this.windows.list()) {
      if (!window.webContents.isDestroyed()) {
        const id = this.windows.idForWebContents(window.webContents);
        if (id) window.webContents.send("adblock:status", this.status(this.windows.profileId(id)));
      }
    }
  }
}
