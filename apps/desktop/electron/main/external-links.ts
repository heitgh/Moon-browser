/**
 * Links que chegam de fora do Moon (B4).
 *
 * Isto é o que falta para "ser o navegador padrão" significar alguma coisa. Sem
 * tratar o link recebido, tornar o Moon padrão é **pior** do que não ser: o
 * usuário clica num link no leitor de e-mail, o Moon ganha foco e o endereço
 * se perde.
 *
 * O código anterior descartava a URL de propósito, e o comentário dizia por
 * quê: "um segundo lançamento ou link externo pode focar um portão, nunca
 * contorná-lo ou navegar". Essa propriedade é mantida aqui — ela é o ponto. O
 * que muda é que, **quando não há portão bloqueado**, o link finalmente abre.
 *
 * Três regras, todas de segurança:
 *
 * 1. **Só `http` e `https`.** O argumento vem da linha de comando, que outro
 *    programa controla. Aceitar qualquer esquema abriria `file://` para ler o
 *    disco, `moon://` para alcançar página interna privilegiada, ou
 *    `javascript:`. A lista é de permissão, não de bloqueio.
 * 2. **Perfil bloqueado não navega.** Se há portão, ele recebe o foco e o link
 *    é descartado: um link externo não pode ser usado para espiar o conteúdo
 *    de um perfil trancado.
 * 3. **Nunca em janela anônima ou de convidado.** O link de fora iria para um
 *    contexto que o usuário reservou para outra coisa, e deixaria rastro onde
 *    ele não espera.
 */

export interface ExternalLinkHost {
  /** Há um portão de perfil bloqueado? Se sim, ele recebe o foco. */
  focusGate(): boolean;
  /** Janela normal, desbloqueada, apta a receber o link. */
  targetWindow(): string | undefined;
  openInTab(windowId: string, url: string): Promise<void>;
  focus(windowId: string): void;
}

/** Aceita apenas endereços web. Devolve a forma normalizada, ou nada. */
export function parseExternalUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return undefined;
  let url: URL;
  try { url = new URL(value); } catch { return undefined; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  return url.toString();
}

/**
 * Extrai os endereços web da linha de comando. O resto dos argumentos (flags
 * do Chromium, caminhos, o próprio executável) é ignorado em silêncio.
 */
export function externalUrlsFrom(argv: readonly string[]): readonly string[] {
  const urls: string[] = [];
  for (const argument of argv) {
    if (argument.startsWith("-")) continue;
    const url = parseExternalUrl(argument);
    if (url && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

/**
 * Abre os endereços recebidos de fora, respeitando as três regras acima.
 * Devolve quantos foram abertos — zero é resultado legítimo, não falha.
 */
export async function openExternalLinks(host: ExternalLinkHost, urls: readonly string[]): Promise<number> {
  // Portão bloqueado vence tudo: foca e não navega.
  if (host.focusGate()) return 0;
  if (urls.length === 0) {
    const idle = host.targetWindow();
    if (idle) host.focus(idle);
    return 0;
  }
  const windowId = host.targetWindow();
  if (!windowId) return 0;
  host.focus(windowId);
  let abertos = 0;
  for (const url of urls) {
    await host.openInTab(windowId, url);
    abertos += 1;
  }
  return abertos;
}
