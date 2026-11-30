# ADR 0007 — Caminho real para extensões Chrome

Status: **Proposto** (decisão do usuário pendente; substitui partes do [ADR 0006](0006-extensions.md))
Data: 30 de novembro de 2026

## Contexto

O [ADR 0006](0006-extensions.md) deixou Extensions desativada: o Electron não
instala CRX e não mira compatibilidade com a Chrome Web Store, então a promessa
de "extensões" ficou bloqueada até existir uma matriz testada.

Desde então, surgiram duas bibliotecas **MIT** do mesmo autor (Samuel Maddock),
amplamente usadas, que preenchem exatamente essa lacuna:

- **`electron-chrome-extensions`** — implementa boa parte das APIs `chrome.*`
  (ação, popups, `chrome.storage`, `chrome.tabs`, menus de contexto) sobre a
  `extensions` API nativa do Electron.
- **`electron-chrome-web-store`** — instala e atualiza extensões a partir da
  Chrome Web Store.

Isso torna possível um caminho **real** para o usuário usar extensões — inclusive
gerenciador de senhas e bloqueador — sem o Moon construir um cofre próprio. Mas
traz três riscos que precisam de decisão antes de ativar qualquer coisa.

## Decisão (proposta)

Fazer um **spike com limite de 2 dias**, atrás da flag `extensions` (já existe,
desligada por padrão), reaproveitando `packages/extensions` (permissões,
runtime, ui). **Nada é ativado no produto até a matriz de compatibilidade medida
existir e o usuário aprovar.**

### Instalação

Suportar, nesta ordem de confiança:

1. **Pasta desempacotada** (desenvolvimento) — menor superfície, já previsto no 0006.
2. **Arquivo `.crx` local** — o usuário traz o arquivo.
3. **URL da Chrome Web Store** — **somente se** a decisão de ToS abaixo permitir.

Botões de ação na barra, popups, página de extensões em Configurações,
consentimento por permissão e revogação, isolamento por perfil, e **desligado em
janelas privadas por padrão**.

### Supply chain

- Fixar hash de cada extensão instalada; lista de bloqueio local.
- Atualização **só com confirmação** do usuário, nunca silenciosa.
- Isolamento por perfil; sem acesso implícito a dados do Moon.

## As três decisões que são do usuário, não minhas

1. **Licença transitiva.** As duas bibliotecas são MIT, mas é preciso confirmar
   a licença de **todas** as dependências transitivas antes de empacotar, e
   registrá-las em `THIRD_PARTY_NOTICES.md`. **Não verifiquei isto** — exige
   instalar os pacotes e varrer o lockfile, o que não foi feito nesta rodada.
2. **Termos da Chrome Web Store.** Instalar da loja a partir de um navegador de
   terceiros pode violar os ToS vigentes da loja. **Se houver dúvida, não ativar
   a instalação pela loja** nesta rodada: manter pasta/`.crx` local e uma lista
   curada, e deixar a decisão para o usuário. Esta é a posição recomendada até
   leitura jurídica dos ToS.
3. **Ativar ou não no release.** Enquanto a matriz medida (abaixo) não existir,
   a flag fica desligada e o README não promete extensões como pronto.

## Matriz de compatibilidade (medida, não prometida)

Num perfil descartável em `D:\Moon-Update\sandbox`, testar e **registrar o que
funciona e o que falha**, por API:

- uma extensão de fixture escrita por nós (popup, ação, `chrome.storage`, `chrome.tabs`);
- gerenciador de senhas (Bitwarden);
- bloqueador (uBlock Origin Lite);
- Dark Reader.

Sem essa matriz, nenhuma alegação de compatibilidade vai ao README.

## Consequências

- O 0006 continua valendo no que diz respeito a marketplace próprio, plugins
  Moon e à postura de "nada ativado sem matriz". Este ADR só abre o caminho
  concreto das bibliotecas MIT e o processo de decisão.
- Se as três decisões do usuário forem favoráveis e a matriz passar, a flag
  `extensions` pode ser ligada num alpha seguinte, com instalação local primeiro
  e loja depois.

## Estado da implementação nesta rodada

**Nenhum código novo de extensões foi escrito nem biblioteca foi instalada.**
Este ADR é a proposta e o plano; a execução do spike depende da aprovação do
usuário (licença, ToS, ativação) e de ambiente com rede para instalar e medir.

## Referências

- https://github.com/samuelmaddock/electron-browser-shell (electron-chrome-extensions, electron-chrome-web-store — MIT)
- https://www.electronjs.org/docs/latest/api/extensions-api
- [ADR 0006](0006-extensions.md)
