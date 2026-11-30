# Moon Browser — fontes da Fase 1

Revalidadas em 2026-11-29 antes da copy da Fase 1.

## Produto e versão

- `README.md` no commit `56aa12569b146a6704a73f8f05614630faf2e184`: última pré-release pública `v0.6.0-alpha.7`; alpha.8 somente em desenvolvimento; assets Windows/Linux x64; limites do aplicativo.
- GitHub Releases API <https://api.github.com/repos/heitgh/Moon-browser/releases?per_page=30>: snapshot consultado em 2026-11-29 contém oito releases; a mais recente é `v0.6.0-alpha.7`, publicada em 2026-11-06 e marcada como prerelease. Não há release estável identificada: tags `demo` e o título “Versão teste” permanecem preliminares mesmo com `prerelease=false`. A API lista assets/digests; a interface só aceita links do repositório e caminho oficiais.
- `docs/product/capabilities.md`: estado de Research/Memory, privacidade local, maturidade e ausência de várias capacidades.
- `docs/security/release-policy.md`: gate de assinatura, limites do updater, sem alpha.8 assinada publicada; alpha.7 antecede o gate.
- `packages/theme-contract/types.ts` e `packages/theme-contract/validator.ts`: tokens/formato controlados. Não provam instalação de temas distribuídos pelo site.
- `docs/MEDIA_KIT.md`: frase de produto, vocabulário e alegações a evitar; versão desse kit está desatualizada e prevalece a evidência mais recente acima.

## Referências de apresentação

- `https://vivaldi.com/`, `https://www.opera.com/` e `https://zen-browser.app/`, consultadas em 2026-11-29 apenas para hierarquia de produto e composição do rodapé. Sem cópia de texto, identidade, marca ou asset.
- `https://developers.google.com/search/docs/fundamentals/seo-starter-guide`, `https://developers.google.com/search/docs/specialty/international/localized-versions` e WCAG 2.2 são fontes para revalidar quando o site entrar no gate de publicação.

## Divergência encontrada

`https://moon-browser.vercel.app` foi inspecionado em 2026-11-29 e anunciava “Version 8.0”, VPN e temas como produto disponível. Isso diverge do repositório e da release API; os claims não foram reproduzidos. A propriedade desse projeto/domínio e a autorização de atualização/deploy não foram verificadas nesta tarefa.
