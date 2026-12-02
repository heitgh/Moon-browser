# Changelog

## 0.7.0-alpha.2 "Lunar" — candidata à publicação

- Integra a interface da branch lunar-ui-lab do Moon-tests-1 à base atual do Moon.
- Home com horizonte, pesquisa central, personalização visível e lateral configurável.
- Cinco presets reversíveis; ferramentas ocultas na lateral continuam acessíveis pelo menu.
- Pesquisa central e serviços laterais usam a navegação real do navegador.
- Corrige Ctrl+K, acessórios da toolbar e navegação das configurações em página completa.
- Mantém os patches de dependências da main; revisão de publicação inclui npm audit.


## 0.7.0-alpha.1 "Nova" — em desenvolvimento; não publicada

### Novas capacidades

- **Extensões Chrome nativas** — instale extensões Chrome desempacotadas; habilite/desabilite sem reiniciar; extensões habilitadas são restauradas automaticamente ao abrir o Moon.
- **IA com Ollama bundled** — Ollama vem pré-configurado como provedor de IA local (sem chave, sem envio externo). Em Configurações → IA conecte Anthropic Claude, OpenAI ou qualquer API compatível com OpenAI. Features: resumo de página, busca semântica no histórico, assistente de escrita (melhorar/encurtar/expandir/traduzir/gramática), sugestões de leitura.
- **Zen 2.0** — Modo Glance revela a UI ao mover o mouse para a borda superior ou esquerda; Painel Essentials oferece controles mínimos flutuantes durante o Zen; modo compacto reduz densidade sem ocultar a interface.
- **Tab Stacks** — agrupe abas com nome; colapso/expansão por stack; mescla de dois stacks; dissolução com retorno das abas para a janela.
- **Performance** — coldBoot -10% (1705 ms mediana de 5 vs 1900 ms baseline); RAM flat (+4–17 MiB em 30 abas).

### Continuação das melhorias da alpha.8

## 0.6.0-alpha.8 — em desenvolvimento; não publicada

- A barra de endereço agora sugere enquanto você digita: favoritos, histórico, uma busca no seu buscador e comandos do navegador (configurações, recursos, nova aba…), com as setas para escolher e Enter para abrir. A primeira linha é sempre a ação direta do que foi digitado — abrir, se parece um endereço; buscar, se é uma frase, e uma frase com espaço nunca vira navegação. As setas percorrem a lista sem mexer no que você escreveu, e Esc fecha. Em janela anônima o histórico não entra nas sugestões. Interruptor `omnibox-suggestions`, ligado por padrão.
- Agora dá para tornar o Moon o navegador padrão do sistema, em Configurações › Sistema. Não existia nada disso no código. Duas cautelas fazem parte do recurso: em execução de desenvolvimento a opção fica indisponível e explica por quê, porque registrar o protocolo ali apontaria para o Electron da pasta do projeto e sujaria a máquina; e o Moon não declara vitória — o estado mostrado vem sempre de uma consulta ao sistema, e no Windows 10 e 11, onde o sistema protege a escolha do usuário, o pedido é registrado e a janela de Configurações do Windows é aberta para você concluir.
- A pílula de proteção parou de dizer "AdBlock carregando" antes de qualquer status chegar. Nada estava carregando nesse momento.
- Atalhos padrão completos, num catálogo único. Faltavam os mais usados no dia a dia: recarregar (Ctrl+R, F5), recarregar ignorando o cache (Ctrl+Shift+R), reabrir a aba fechada (Ctrl+Shift+T, que não existia em nenhum lugar do código), ir para uma aba pelo número (Ctrl+1 a Ctrl+8 e Ctrl+9 para a última), favoritos (Ctrl+D e Ctrl+Shift+O), downloads (Ctrl+J), histórico (Ctrl+H), página inicial (Alt+Home) e nova janela (Ctrl+N). Recarregar agora atinge a **página**: o menu usava o `role` nativo, que recarrega a janela — isto é, a interface do Moon — e deixava o site intacto. Esc também passou a parar o carregamento quando não há nada aberto para fechar.
- Os atalhos deixaram de colidir com AltGr. A comparação antiga ignorava a tecla Alt, e no Windows AltGr chega como Ctrl+Alt. Quando a combinação produz um caractere, isso não dava problema, porque a tecla reportada passa a ser o próprio caractere; mas nas combinações de AltGr que **não** produzem caractere, a letra chegava como se fosse Ctrl+letra — então AltGr+T abria uma aba. Agora cada modificador tem de bater exatamente.
- O AdBlock parou de baixar listas de filtro só porque o navegador abriu. As listas vinham de `raw.githubusercontent.com` na subida do app, sem olhar a configuração do usuário: quem deixava a proteção contra rastreadores **desligada** também era levado a contatar esse terceiro, antes de navegar em qualquer coisa. Agora o motor de filtros é carregado na primeira requisição que a proteção realmente filtraria — nada de rede enquanto a proteção estiver desligada, e nada só por abrir o Moon. A URL continua fixada num commit revisado. Em troca, a primeira requisição filtrável de cada sessão passa sem filtro enquanto as listas carregam, como já acontecia na janela de subida.
- A barra de endereço parou de apagar o que está sendo digitado. Qualquer atualização da aba — título, favicon, fim do carregamento — reescrevia o campo sem condição, e numa aba nova o valor reescrito era vazio: abrir uma aba e digitar um endereço rápido fazia o texto desaparecer e o Enter enviar vazio. Agora o que o usuário digitou vale até ser enviado ou até a aba ativa mudar; trocar de aba continua mostrando a URL da nova aba, e redirecionamento iniciado pela página continua aparecendo quando não há nada sendo digitado. O E2E de restauração de sessão, vermelho desde antes desta rodada, ficou verde sem alteração no teste.
- Teclado e foco: a aba deixou de ser um botão com outro botão dentro, e a faixa passou a ser uma lista de abas com um único ponto de tabulação — setas andam entre abas, Enter ativa, Delete fecha. O foco agora sobrevive à atualização da faixa, em vez de voltar ao início da página a cada mudança de título ou favicon. A Central de comandos prende o Tab enquanto está aberta e devolve o teclado a quem o tinha ao fechar.
- As URLs citadas pelo Research passaram a ir sem query e sem fragmento para nota, memória e Markdown exportado, onde vazavam identificador de sessão e rastreador (SEC05). A validação de página sensível continua olhando o endereço inteiro antes do corte, e a URL navegável mantém a query, para a retomada de sessão reabrir a página certa.
- Buscar na página (Ctrl+F): barra com campo, contagem "n de N", ocorrência anterior e seguinte, Esc para fechar e leitura por leitor de tela. Entrada validada na fronteira do IPC e restrita à aba da própria janela; a contagem zera ao navegar. Interruptor `find-in-page`, ligado por padrão.
- A barra de endereço voltou a ser escrita só pelo frame principal: navegação na mesma página e falha de carregamento vindas de subframe (iframe de terceiro, anúncio, widget) não alteram mais a URL exibida nem levantam erro para a aba inteira (SEC01). Testes defensivos cobrem subframe e frame principal.
- Ensaio assinado de release agora pode rodar sem publicação; Windows verifica instalador, portátil e executável interno. Feed `signed-alpha` separa a atualização verificada da `alpha.8` do feed legado; a passagem da `alpha.7` exige instalação manual uma vez.
- O botão de atualizações agora fica visível na barra de abas, mantém um indicador quando há versão nova e permite verificar novamente após falha de rede; o painel sempre oferece a página oficial de lançamentos, inclusive em janelas anônimas por ação manual.
- Opções de isolamento, sandbox, segurança web e conteúdo inseguro centralizadas em todas as janelas, views e popups.
- Anexação de webviews negada; redirecionamentos de abas para protocolos privilegiados bloqueados.
- Canal IPC de zoom restrito ao documento local registrado ou à aba web pertencente à janela.
- Cinco fuses configurados no empacotador e verificados no binário gerado pelo CI.
- Testes negativos adicionados para configurações, protocolos e emissor do IPC.
- O instalador Windows de release agora exige Authenticode e publisher; AppImage de release embute chave Ed25519 e só instala update com assinatura verificada. Builds sem raiz de confiança usam a página oficial.
- Workflow manual exige assinatura GPG dos pacotes Linux, SBOM CycloneDX, checksums e verificação dos artefatos. Chaves de produção e homologação de upgrade ainda pendentes.
- Fechamento nativo da janela privada limpa dados de site, cache HTTP, cache de autenticação e DNS; E2E cobre cookies, localStorage, IndexedDB, Cache Storage, service workers e zoom.
- Listas Ghostery passaram a usar commit fixo em vez de `master`; a primeira consulta automática ainda requer revisão de consentimento ou empacotamento de regras.
- Benchmark local reprodutível para 10/30 abas, inicialização, CPU, RAM, abertura de aba e disco; custos altos documentados sem alegar ganho de desempenho.
- BUGS histórico arquivado em `docs/review/`, matriz de compatibilidade e documentação de rede/release revisadas.

## Em revisão — etapa 5: privacidade (não publicada)

- Central de privacidade por perfil, exceções por origem, filtro de cookies HTTP, permissões e limpeza de dados do site.
- Revisão nativa para executáveis baixados, leitura do Research e exclusões sensíveis.

## Integradas — etapas 3 e 4: medidor e economia de recursos (não publicadas)

- Menu Recursos, coleta nativa de RAM/CPU, contagem de processos únicos e associação de abas a PIDs compartilhadas.
- Política de economia por perfil com suspensão opt-in de abas estáticas autorizadas, exceções, indicador visual e retomada com histórico e rolagem em memória.
- Amostras iniciais/indisponíveis e totais parciais indicados; consulta limitada ao painel aberto, sem telemetria.
- O alvo de RAM é indicativo. A suspensão recarrega páginas estáticas verificadas ao retomar.

## Integrada — etapa 2: proteção de acesso (não publicada)

- Senha por perfil com scrypt, sal único e espera progressiva após erros.
- Janela isolada exige desbloqueio antes de abrir o banco e restaurar abas; IPC respeita o bloqueio.
- Controles para alterar/remover senha, bloquear agora e configurar inatividade ou bloqueio do sistema (Windows/macOS).
- A proteção não criptografa os arquivos e não oferece recuperação de senha; a ativação exige confirmação nativa desses limites.
- PR #39 integrado com qualidade, UI e builds Windows/Linux aprovados. Nenhuma nova release foi publicada.

## Integrada — etapa 1: encerramento e recuperação (não publicada)

- Encerramento aguarda IPC, gravações, destruição efetiva das páginas e checkpoint SQLite antes da saída normal.
- Operações SQLite são enfileiradas por conexão; aberturas concorrentes do mesmo perfil compartilham uma instância.
- Recuperação isolada restaura backup validado, exporta arquivos brutos ou cria um perfil independente preservando os dados anteriores.
- Registro danificado pode ser reconstruído mediante confirmação, com cópia do original e preservação das pastas existentes.
- Backup SQLite antes da instalação de atualização; falha impede iniciar o instalador. Não inclui partições Chromium.
- Matriz de testes e builds Windows/Linux aprovada no PR #37, integrado à main. Isso não equivale à homologação de upgrade entre instaladores nem à publicação de nova versão.

## 0.6.0-alpha.5 — publicada como pré-release (2026-10-26)

- Nexus Inc.: atualização nativa do pacote Moon/Chromium, com progresso e confirmação de instalação (Windows instalado e AppImage).
- Barra de downloads sob a página, com progresso, velocidade e controles.
- Electron 45 e adaptação da API de clipboard; verificação diária de dependências.
- Downloads privados isolados por janela, encerramento com prazo e backup antes de migrações.
- Seis instaladores, dois checksums e manifestos de atualização publicados após os gates Windows/Linux. Happy DOM e fast-uri atualizados; auditoria sem vulnerabilidades.
- Login real WhatsApp/Pinterest/Google e atualização entre dois pacotes instalados continuam sem homologação local.


## 0.6.0-alpha.4 — publicada como pré-release (2026-10-23)

- Fronteira central do IPC com validação de janela, WebContents, documento, frame e limites de argumentos.
- Permissões usam a origem do frame solicitante; imagens usam conexão fixada ao IP público validado por salto.
- Diagnóstico local opt-in, matriz Windows/Linux e regressões adicionais.
- Gerenciamento de áreas com arquivamento e exclusão com mover/fechar abas; partição de cookies preservada na restauração.
- Ícones locais YouTube/GitHub, cache de favicons por site e aviso assíncrono de nova versão.
- Feed de atualização diferencia versões atuais de tags históricas antigas; teste de caminhos compatível com Windows.
- Evidências no workflow de release Windows/Linux: typecheck/lint, 205 unitários, 35 integração, 22 Electron/SQLite, 16 E2E e CodeQL passaram. Timeouts de encerramento em um workflow independente estão registrados em MB-016. Login real e GPU física continuam pendentes.
- Pacotes Windows/Linux e checksums publicados na [release oficial](https://github.com/heitgh/Moon-browser/releases/tag/v0.6.0-alpha.4). A seleção de anexos exclui relatórios E2E e rejeita conjuntos incompletos.
- IA local e instalação automática ficam fora desta entrega. A alpha.3 requer uma instalação manual inicial para receber o novo verificador. Veja [relatório](docs/review/next-update-validation.md).

## 0.6.0-alpha.3 — integração oficial (2026-10-19)

- Ctrl++/Ctrl+-/Ctrl+0 alteram somente o site ativo; Ctrl + scroll altera a UI.
- Barra de título integrada às guias, com minimizar, maximizar/restaurar e fechar.
- Wallpaper compartilhado entre Home e guias, preservando filtros, biblioteca, animação e fallback estático.
- Compatibilidade com configurações V4 existentes e preview reversível.
- Instalador Windows por usuário, sem exigir elevação, e versão portátil.
- Electron e ferramentas de teste atualizados; publicação oficial Windows/Linux com checksums pelos gates existentes.

## 0.6.0-alpha.2 — publicada como prerelease (2026-09-14)

- Quality aprovado: TypeScript, lint, 141 unitários, 34 de integração, 20 Electron/SQLite, 11 E2E (2 probes externos separados), audit no nível alto e build Linux.
- Matriz de compatibilidade aprovada: 1 cenário determinístico de cookie/redirect/OAuth/crash e 2 sondas externas, Pinterest e TikTok.
- CodeQL e builds de instaladores Windows/Linux aprovados; publicação permaneceu ignorada e os artefatos não são downloads oficiais.

- recuperação automática limitada a duas tentativas para renderer travado, com mensagens legíveis e sem detalhes internos;
- popups de autenticação preservam `window.opener` inclusive quando Chromium informa disposition `default`;
- user-agent compatível com Chromium, sem tokens Electron/Moon que provocam bloqueios artificiais;
- pipeline de requisições passa a falhar aberto quando uma política excede 1,5 s;
- navegação principal e endpoints de identidade não são bloqueados pelo AdBlock;
- modo Simples nasce compacto, com toolbar/abas/sidebar menores, drawer sobreposto e workspaces somente na Home;
- matriz Electron para cookie, redirect, OAuth e crash; sondas reais de Pinterest/TikTok são opt-in e informativas;
- downloads Windows/Linux e checksums publicados em `v0.6.0-alpha.2` após aprovação dos gates.


## 0.6.0-alpha.1 — atualização local (2026-09-08)

- Pesquisa local de até cinco abas, trechos com fontes e roteiros de estudo; IA generativa permanece indisponível.
- Memória explícita por categoria/workspace, expiração, inspeção, exportação, exclusão e retomada de sessões por URLs.
- Notas e downloads na Central de comandos; correções de revisão, foco e autosave independente entre notas.
- Correções de contraste claro, isolamento DOM dos testes e nomes versionados de artefatos.
- Publicação somente manual após qualidade/build e ambiente de aprovação configurado; esta versão é prerelease.
- Dependência indireta js-yaml atualizada para 4.3.2 para corrigir alerta alto; dois alertas moderados nas ferramentas de teste permanecem registrados.
- [Escopo, evidências e limitações](docs/update/RELATORIO.md). Nenhuma publicação ou migração oficial realizada.

## 0.5.0-demo.2 — Personalization Studio V4 (2026-08-30)

### Adicionado

- perfil canônico em SQLite para workspaces, favoritos, histórico e notas, com contrato IPC compartilhado e validado;
- janela anônima real por `Ctrl/Cmd+Shift+N`, identidade visual, partição efêmera, limpeza no fechamento e E2E de não restauração;
- decisões de permissão persistentes e revogáveis por origem, com armazenamento efêmero separado no privado;
- pipeline único de `webRequest` para composição do AdBlock e futuras políticas;
- preflight, mapa de impacto e threat model do update massivo.
- onboarding de seis etapas, pulável, retomável e com preview transacional das preferências;
- detecção local de Chrome/Chromium, Brave, Vivaldi, Edge e Firefox, preview de contagens e importação transacional somente de favoritos/histórico selecionados;
- Settings V4 nos modos Simples e Avançado, com “Ver tudo” explícito, busca por intenção, deep links, preview recolhível e indicação de draft;
- documento de personalização V4 canônico em SQLite, migração idempotente de V2/V3, último estado válido transacional e `localStorage` restrito a espelho/recuperação;
- canais IPC limitados e validados para hidratação e commit único da personalização, com gravação bloqueada em janelas privadas;
- biblioteca única para temas nativos, criações do usuário e pacotes `.moontheme`, exibindo origem, confiança, versão, capacidades e estado ativo;
- biblioteca visual de temas com busca, filtros, ordenação, thumbnails determinísticas, favoritos, contador de uso, seleção parcial de áreas, duplicação e até dez revisões locais para rollback;
- editor de ícones semânticos com busca, categorias, importação unitária ou por pack, preview, reset granular e persistência por perfil/workspace;
- contrato `.moontheme` V2 retrocompatível com V1, incluindo thumbnail declarada, tokens de Home/movimento e wallpaper GIF animado validado por MIME/hash;
- editor direto sobre a Home real com Pointer Events, alternativa de teclado, tray de conteúdo, preview transacional e portabilidade `.moonhome` estritamente validada;
- seis posições para o botão de nova aba, incluindo oculto com `Ctrl/Cmd+T` preservado;
- Icon Registry com allowlist SVG, atualização dos ícones montados e fallback nativo atômico em conteúdo rejeitado;
- cores semânticas por região e extração opcional de paleta inteiramente local a partir de PNG/JPEG/WebP;
- wallpapers GIF e WebP animados locais com poster estático, controle manual, pausa quando a Home está oculta, em baixa bateria ou com redução de movimento, além de validação de assinatura, decode e dimensões;
- abas horizontais ou verticais dos dois lados, com largura configurável e fallback responsivo;
- Central de comandos por `Ctrl/Cmd+Shift+P`, reunindo comandos, abas, histórico, favoritos, workspaces e configurações;
- Foco/Zen temporizado, Pomodoro, contínuo ou até horário, com presets, allowlists, pausa, extensão, recuperação e resumo local;
- composições realmente distintas da Home para Minimalista, Foco, Estudo, Trabalho e Desenvolvimento.
- perfis locais com nome, avatar e cor, indicador no chrome, SQLite e partições Chromium isolados, troca protegida por rascunho e migração preservando o diretório atual como perfil Padrão;
- perfil convidado inteiramente temporário, downloads filtrados por perfil e exclusão com resumo, confirmação forte e backup local opcional.
- contratos de sync offline-first, provider fixture em memória, merge não destrutivo, tombstones, conflitos determinísticos, retry/cancelamento e revogação de dispositivos;
- E2EE com AES-256-GCM, metadata autenticada, nonce único, chave mestra separada da frase, wrapping por KDF versionada e recovery key exportável;
- cofre local isolado por contrato, origem HTTPS exata, revelação consciente, auto-lock e backend seguro em memória exclusivo para testes.
- contrato de fronteira do futuro Moon Hub e intent de preview curto, opaco e sem URLs/payload executável.

### Corrigido

- disputa grid/flex no container raiz;
- marker do renderer deixando de ser autoridade da migração SQLite;
- janela privada podendo sobrescrever a sessão normal com uma lista vazia;
- falha ao persistir uma permissão deixando cache e callback do Chromium em estado inconsistente;
- rodapé da Personalização sobrepondo os últimos controles roláveis;
- métricas de Home, abas e drawer misturando inicialização/feedback do produto com espera da automação.
- botões de formulários visuais que não submetiam por herdarem `type="button"`;
- importação de SQLite em WAL que ignorava os sidecars `-wal`/`-shm`;
- deduplicação que não reconhecia URLs repetidas dentro do mesmo payload;
- resumo de Foco contando pausas como tempo focado;
- automações de performance/captura bloqueadas pelo onboarding e overflow horizontal no seletor de níveis de Settings.
- sessões e modelos do Core permanecendo órfãos ao fechar uma janela durante a troca de perfil.
- tema salvo deixando de aparecer como ativo depois de reabrir o Studio e wallpaper animado permanecendo pausado ao reaplicar um tema.

### Desempenho

- atualizações de abas web deixam de reconstruir a árvore da Home enquanto ela está oculta;
- a sonda separa cold boot, Home quente, feedback da aba, confirmação da superfície e transição do drawer.

### Segurança

- histórico/notas não são expostos ou gravados pela janela privada;
- payloads de perfil e permissões são limitados por tipo, tamanho, protocolo e origem no main;
- AdBlock não remove mais handlers de outras políticas ao ser desativado.
- o importador usa IDs opacos, raízes conhecidas, cópia temporária read-only, limites, protocolos HTTP(S), limpeza de staging e transação SQLite;
- cookies, tokens, sessões autenticadas, senhas, carteiras, extensões e arquivos internos não são importados;
- Moon Intelligence permanece invisível no shell e bloqueada pelo gate de release mesmo diante de override local.
- IDs, nomes, avatares e cores de perfil passam por contrato compartilhado; o registro é atômico e só marca a migração após o SQLite existente abrir com sucesso.
- `mobile-sync` passa a ser release-gated; sem provider oficial, nem override local pode fazer a UI simular sincronização;
- testes procuram texto conhecido nos envelopes/provider e nos registros selados do cofre para impedir vazamento em claro.

## 0.5.0-demo.1 — Demo pública (2026-08-27)

### Consolidado

- transferência da arquitetura validada em `heitgh/Moon-tests-1` para o repositório oficial `heitgh/Moon-browser`, preservando os dois históricos;
- versão do produto, workspaces npm, metadados, links e documentação alinhados à série `0.5 Demo`;
- README reconstruído com estado real, arquitetura, segurança, guia de screenshots, comunidade, roadmap e ideias estratégicas;
- navegação, abas, workspaces, Home, Settings V4, SQLite, sessões, downloads, AdBlock, permissões, menu contextual e Moon Themes apresentados como capacidades da demo;
- IA, extensões, plugins, Smart Spaces, Timeline, VPN, sync e auto-update mantidos desativados até implementação verificável;
- build Linux validado em AppImage e Debian, além dos gates de TypeScript, ESLint, testes e auditoria de dependências.

### Observação de versionamento

- a tag histórica `v1.0.0` descreve o protótipo inicial; `0.5.0-demo.1` passa a representar a maturidade da arquitetura reconstruída e não remove o histórico anterior.

## Unreleased — Moon Themes e menu contextual (2026-08-26)

### Adicionado

- contrato canônico `.moontheme` v1 com assinatura Ed25519, hashes, compatibilidade, MIME e schemas estritos;
- importação manual com quarentena, diff, confiança visível, confirmação, exportação, versões, aplicação, remoção e rollback;
- menu contextual nativo para página, links, seleção, edição, imagens, vídeo e áudio, integrado a clipboard, impressão e downloads;
- buscador configurado sincronizado com o processo principal para pesquisas da seleção.

### Segurança

- bloqueio de traversal, caminhos absolutos, symlinks, ZIP bombs, arquivos não declarados, tipos executáveis, MIME falso e SVG ativo;
- nenhum preload, IPC, Node ou script DOM foi exposto às páginas remotas;
- ativação do tema só é persistida depois que a Personalização V2 aceita o preview e o usuário confirma as mudanças.

## Unreleased — Reconstrução ergonômica, Fase A (2026-08-26)

### Alterado

- sistema visual centralizado em tokens semânticos de tipografia, espaço, alturas, raios, sombras, foco e movimento;
- chrome ativo alinhado a um piso legível de 13–14 px e alvos principais de 40 px;
- defaults de novos perfis atualizados sem alterar o formato nem a migração da Personalização V2;
- folhas estruturais legadas removidas da composição ativa para evitar regras concorrentes;
- capturas de regressão ampliadas para quatro resoluções, página aberta, drawer e seis categorias.

### Qualidade

- smoke Electron isolado do perfil local;
- contratos unitários dos tokens e E2E geométrico de legibilidade, alvos e overflow;
- medição local reproduzível com `npm run measure:ui`.

## Unreleased — Personalização V2, Fase 1 (2026-08-25)

### Adicionado

- Central de personalização conectada à janela ativa, com preview, aplicar, cancelar, undo/redo e reset granular.
- Perfis globais ou por workspace para aparência, layout, Home, tipografia e pesquisa.
- Home configurável com grid, widgets, atalhos, cards e favoritos; toolbar reordenável por botões ou teclado.
- Temas salvos, migração de preferências V1, exportação e importação versionada.
- Persistência V2 coberta por testes de unidade, integração e reinício real do Electron.

### Segurança

- Importação rejeita versões, estruturas, URLs, cores e fontes inválidas antes de persistir.
- Wallpaper remoto é opt-in: somente HTTPS público, com redirects, MIME e tamanho limitados; a CSP do renderer continua sem acesso remoto direto.

## 0.1.0 — Foundation Recovery (2026-08-24)

### Adicionado

- CI determinístico com typecheck, lint, unit, integração, SQLite no Electron, E2E, audit e build.
- Application Service inicial conectado a TabManager, StateStore e EventBus.
- adapter `better-sqlite3`, migrations versionadas e repositories no processo principal.
- migração idempotente do perfil v1 com backup local e transação.
- restauração de abas não privadas após restart, coberta por E2E real.
- schema compartilhado e versionado de backup/importação.
- wallpapers locais, capturas atuais e ADRs de fundação.

### Alterado

- entrypoints, preload, workspaces npm e configuração de build foram unificados.
- shell foi separado em componentes de Home, toolbar, abas, workspaces e permissões.
- CSS foi separado em shell, Home, painéis, settings, responsividade e acessibilidade.
- flags de IA, extensões, Smart Spaces, Timeline e updater refletem o estado real: desativadas.

### Segurança

- CSP do renderer deixou de autorizar imagens e conexões HTTPS remotas por padrão.
- import/export passa por validação estrutural e limites antes de I/O.
- sessões privadas não são persistidas.

### Removido

- preloads e shell duplicados comprovadamente fora do runtime.
- CSS `preview-*` sem consumidor.
- wallpapers remotos carregados automaticamente.
