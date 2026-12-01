/**
 * Navegador padrão do sistema (B4).
 *
 * Duas honestidades embutidas, e as duas importam mais que o recurso:
 *
 * 1. **Nunca em execução de desenvolvimento.** `setAsDefaultProtocolClient`
 *    escreve no registro do Windows (ou no `xdg` do Linux) apontando para o
 *    binário em execução. Fora de um app empacotado, isso registraria o
 *    `electron.exe` da pasta `node_modules` como o navegador do usuário e
 *    sujaria a máquina dele. Então, sem empacotamento, isto não faz nada e diz
 *    que não faz.
 * 2. **Não declara vitória.** No Windows 10 e 11 o sistema protege a escolha do
 *    usuário (UserChoice): registrar o protocolo **não** torna o app padrão. O
 *    único jeito honesto é tentar, **reconsultar o sistema**, e se ainda não
 *    for padrão, abrir as Configurações do Windows para o usuário concluir — é
 *    o que os outros navegadores fazem. O estado relatado vem sempre de
 *    `isDefaultProtocolClient`, nunca de "eu chamei a função, então deu certo".
 */

/** Protocolos que definem "ser o navegador": o que um link clicado usa. */
export const WEB_PROTOCOLS = ["https", "http"] as const;

/** Página de aplicativos padrão do Windows. */
export const WINDOWS_DEFAULT_APPS = "ms-settings:defaultapps";

export interface DefaultBrowserHost {
  readonly packaged: boolean;
  /**
   * Build portátil ou AppImage: o executável roda de uma pasta temporária que
   * desaparece ao sair, então o registro apontaria para um caminho morto. O
   * `NativeUpdater` deste projeto já recusa esses dois casos pelo mesmo motivo.
   */
  readonly portable: boolean;
  readonly appImage: boolean;
  readonly platform: string;
  isDefaultProtocolClient(protocol: string): boolean;
  setAsDefaultProtocolClient(protocol: string): boolean;
  openExternal(url: string): Promise<void>;
}

export interface DefaultBrowserStatus {
  /** Dá para mexer nisso nesta execução? Falso em build de desenvolvimento. */
  readonly supported: boolean;
  /** O sistema diz que o Moon é o padrão para https e http. */
  readonly isDefault: boolean;
  /**
   * O pedido foi registrado e o sistema ainda não aponta para o Moon. Como o
   * usuário conclui depende da plataforma, e dizer "abri a janela do Windows"
   * no Linux seria mentira dupla — o sistema e a janela.
   *
   * - `windows-settings`: a janela de Aplicativos Padrão foi aberta;
   * - `system-dialog`: o próprio sistema pede a confirmação (macOS);
   * - `manual`: não há para onde mandar o usuário (Linux sem `.desktop`).
   */
  readonly completion?: "windows-settings" | "system-dialog" | "manual";
  /** Por que não é possível, quando `supported` é falso. */
  readonly reason?: string;
}

export class DefaultBrowserService {
  constructor(private readonly host: DefaultBrowserHost) {}

  #supported(): { readonly supported: boolean; readonly reason?: string } {
    if (!this.host.packaged) {
      return {
        supported: false,
        reason: "Disponível apenas no Moon instalado. Em execução de desenvolvimento, isto registraria o Electron da pasta do projeto como seu navegador."
      };
    }
    if (this.host.portable || this.host.appImage) {
      return {
        supported: false,
        reason: "Disponível apenas no Moon instalado. Nesta forma portátil o executável roda de uma pasta temporária, e o registro apontaria para um caminho que desaparece ao fechar o Moon."
      };
    }
    if (!["win32", "linux", "darwin"].includes(this.host.platform)) {
      return { supported: false, reason: `Sistema não suportado: ${this.host.platform}.` };
    }
    return { supported: true };
  }

  /** Só consulta. Nunca escreve nada no sistema. */
  status(): DefaultBrowserStatus {
    const { supported, reason } = this.#supported();
    if (!supported) return { supported: false, isDefault: false, ...(reason ? { reason } : {}) };
    return { supported: true, isDefault: this.#isDefault() };
  }

  #isDefault(): boolean {
    // Padrão de verdade é ser padrão para **todos** os protocolos web: ser só
    // de `http` e não de `https` não serve para nada no uso diário.
    return WEB_PROTOCOLS.every(protocol => this.host.isDefaultProtocolClient(protocol));
  }

  /**
   * Pede ao sistema para tornar o Moon o padrão e **reconsulta** o resultado.
   * No Windows, quando o registro não basta, abre as Configurações do sistema.
   */
  async makeDefault(): Promise<DefaultBrowserStatus> {
    const { supported, reason } = this.#supported();
    if (!supported) return { supported: false, isDefault: false, ...(reason ? { reason } : {}) };

    for (const protocol of WEB_PROTOCOLS) this.host.setAsDefaultProtocolClient(protocol);

    // O que vale é o que o sistema responde depois, não o retorno da chamada.
    if (this.#isDefault()) return { supported: true, isDefault: true };

    if (this.host.platform === "win32") {
      // Abrir a janela pode falhar, e o registro já foi feito: não vale perder
      // o estado por isso. Cai para `manual`, que não promete janela nenhuma.
      try {
        await this.host.openExternal(WINDOWS_DEFAULT_APPS);
        return { supported: true, isDefault: false, completion: "windows-settings" };
      } catch {
        return { supported: true, isDefault: false, completion: "manual" };
      }
    }
    if (this.host.platform === "darwin") return { supported: true, isDefault: false, completion: "system-dialog" };
    // Linux: `setAsDefaultProtocolClient` depende de `xdg-settings` e de um
    // `.desktop` instalado. Sem isso falha em silêncio, e não há janela de
    // sistema para abrir — então o honesto é dizer que ficou manual.
    return { supported: true, isDefault: false, completion: "manual" };
  }
}
