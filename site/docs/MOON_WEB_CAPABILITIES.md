# Moon Browser — matriz de capacidades e evidências

**Conferida em:** 2026-11-30 · **Commit do site:** `03e4cd3` · **Commit do produto inspecionado:** `56aa12569b146a6704a73f8f05614630faf2e184`. O build do site foi executado localmente; a existência de código ou captura não prova disponibilidade em um instalador publicado.

| Item | Estado verificado | Evidência e limite | Formulação pública permitida |
| --- | --- | --- | --- |
| Última versão pública | **Confirmada como pré-release** | GitHub Releases API: `v0.6.0-alpha.7`, publicada em 2026-11-06; `prerelease=true`, não draft. Snapshot da API revisto em 2026-11-29. | “Última pré-release pública encontrada: v0.6.0-alpha.7.” Sempre indicar alpha/experimental. |
| Canal estável | **Nenhum estável identificado neste snapshot** | A API retornou oito releases. `v0.5.0-demo.1`, `v0.5.0-demo.2` e `v1.0.0` (“Versão teste”) trazem `prerelease=false`, mas suas tags/títulos indicam demo/teste; o site os classifica como prévias. | Nunca chamar demo/teste de estável; mostrar o canal preliminar explicitamente. |
| Instaladores | **Assets oficiais publicados** | API oficial lista Windows x64 (Setup e Portable) e Linux x64 (AppImage, DEB, RPM, pacman). Nenhum instalador macOS/ARM/mobile encontrado nessa release. A página não baixa automaticamente nem escolhe SO pelo visitante. | Exibir somente assets encontrados; demais plataformas mostram indisponibilidade, sem botão falso. |
| Integridade e assinatura | **Checksum disponível; assinatura não equivale** | A API fornece digest SHA-256 para os assets e a release inclui `SHA256SUMS-*.txt`. A `docs/security/release-policy.md` informa que a alpha.7 antecede o novo gate Ed25519 e que não há alpha.8 assinada publicada. | Exibir digest/checksum com a ressalva de que isso não é assinatura digital nem prova de publicador. |
| Electron + Chromium | **Documentado no produto** | `README.md`, changelog e manifesto do repositório. A instalação pública inclui Chromium; dependências seguem licenças próprias. | “Navegador desktop baseado em Electron + Chromium.” Sem prometer anonimato, segurança absoluta ou superioridade. |
| Workspaces, Home e personalização | **Descritos no README; build da captura não identificado** | README e imagens do repositório; data/build das capturas não está embutida nos arquivos e não foi associado a um instalador específico. | Explicar que a documentação/capturas mostram o produto em desenvolvimento e que recursos podem variar na alpha pública. |
| Research, notas e Memory | **Research experimental; Memory/sessões experimentais** | `docs/product/capabilities.md`, README e capturas reais `assets/screenshots/update-research.png` / `update-study-note.png`. A documentação diz que Research usa seleção local, não IA generativa, e que o estado do código não homologa o instalador. | Chamar Research de experimental; não anunciar IA, envio de conteúdo a modelo externo, sincronização ou disponibilidade garantida na alpha. |
| Temas `.moontheme` | **Envio privado em prévia; distribuição pública não ativa** | `packages/theme-contract` valida o pacote no servidor contra a última release pública verificada; RLS e bucket privado preservam submissões pendentes. Autoria/direitos não são comprovados pela assinatura do pacote e nenhum moderador foi provisionado. | “Envie um tema para revisão” somente na prévia autenticada; pacote fica privado e pendente. Não anunciar galeria, aprovação, download ou aplicação no Moon. |
| Sincronização, cofre, extensões, PDF, macOS/mobile | **Não disponíveis/homologados conforme docs do produto** | README, capabilities, roadmap e release policy. | Manter como limitações/roadmap, nunca como capacidade pronta. |
| Site nesta fase | **F1 preservada; F2 parcial em prévia privada** | Supabase Auth, perfis públicos opcionais, preferências privadas e envio privado de pacotes estão implementados. Nenhum dado foi migrado nem conta de teste criada. Exclusão, retenção numérica, moderação, galeria, denúncias, apelação e distribuição não estão ativos. | Identificar a comunidade como prévia técnica; não prometer retenção, exclusão concluída, revisão disponível ou distribuição pública. |

## Fontes primárias

- Release API, dados consultados em 2026-11-29: <https://api.github.com/repos/heitgh/Moon-browser/releases?per_page=30>
- Releases e arquivos oficiais: <https://github.com/heitgh/Moon-browser/releases>
- Código e documentos no snapshot acima: `README.md`, `docs/product/capabilities.md`, `docs/security/release-policy.md`, `docs/roadmap/status.md`, `docs/MEDIA_KIT.md` e `packages/theme-contract/types.ts`.
- Capturas são arquivos existentes no repositório, não gravações produzidas nesta tarefa; build/data individual não disponíveis nos metadados.

## Revalidação obrigatória

Atualizar a matriz ao consumir outro release e só ampliar a copy depois de conferir o artefato público correspondente. `main`/alpha.8, changelog de desenvolvimento e screenshot isolado não autorizam anunciar disponibilidade da alpha.8.
