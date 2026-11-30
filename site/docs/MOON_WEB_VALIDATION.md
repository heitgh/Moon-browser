# Moon Browser — relatório de validação da Fase 1

**Estado:** implementação pronta para revisão técnica; não aceita nem publicada. **Site:** `03e4cd3` (`v0/moon-browser-site-mvp`) · **base do produto:** `56aa12569b146a6704a73f8f05614630faf2e184`. **Registro:** 2026-11-30. Lighthouse foi executado em 2026-11-30 UTC.

**Ambiente:** Linux x64, Node 24.16.0, Next.js 16.4.6, Chrome instalado no workspace. Foram verificados um build de produção local (`next start`, `localhost:3002`) e o preview de desenvolvimento separado. Nenhum deploy público foi feito.

## Gates técnicos executados

| Gate | Resultado | Evidência/limite |
| --- | --- | --- |
| Instalação limpa | Aprovado | `npm --prefix site ci` a partir de `site/package-lock.json`. |
| Typecheck | Aprovado | `npm --prefix site run typecheck`. |
| Lint | Aprovado | `npm --prefix site run lint`; o script usa `eslint . --max-warnings=0`. |
| Testes do site | Aprovado | `npm --prefix site run test`: 7/7. Cobre rotas e idiomas, seleção equivalente, URLs de assets oficiais, rejeição de drafts, classificação demo/teste e snapshot datado quando a API falha. |
| Build de produção | Aprovado | `npm --prefix site run build`; 36 páginas localizadas geradas estaticamente. |
| Auditoria npm | Aprovado | `npm --prefix site audit --audit-level=high`: 0 vulnerabilidades no lockfile do site, incluindo dependências de desenvolvimento. |
| CI | Passou na branch | `.github/workflows/moon-site.yml` valida instalação, typecheck, lint, testes e build. GitHub Actions run `46346469453` passou no commit `2a4aff0` em 2026-11-30; o workflow não faz deploy. O pipeline desktop existente não foi alterado. |
| Catálogo de releases | Aprovado | API real consultada; oito releases listadas. A seleção manual `v0.5.0-demo.2` permaneceu na URL após recarregar. Teste unitário cobre fallback datado sem API. Não foram baixados instaladores. |
| Rotas e metadados | Aprovado no preview local | 36/36 rotas (12 por idioma) retornaram HTTP 200 com `<title>`, descrição e `<main>`; `/en/themes` retornou 404. Troca de espanhol `/es/versiones` para inglês `/en/releases` preservou a página equivalente. |
| SEO do preview | Bloqueado intencionalmente para indexação | `MOON_WEB_BASE_URL` permanece vazio porque propriedade do domínio/origem não foi confirmada. As páginas têm `noindex,nofollow`; `robots.txt` bloqueia `/`; `sitemap.xml` está vazio e não há canonical/hreflang emitidos. Isso evita indexação acidental, mas o site ainda precisa de uma origem confirmada para o gate SEO público. |
| Resposta HTTP | Aprovado no build local de produção | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva, CSP `Report-Only` e HSTS `max-age=63072000` observados. O navegador só aplica HSTS em HTTPS; CSP continua somente em modo de relatório, não é uma política de proteção aplicada. |
| Privacidade no navegador | Aprovado no teste local | Sem cookies, localStorage/sessionStorage ou origens de terceiros observadas na página. Analytics, contas, uploads, pagamentos e banco não foram adicionados. Logs e retenção do provedor de hospedagem continuam sem verificação. |

## Lighthouse — laboratório, não dados de campo

Lighthouse 13.6.0 no build local de produção, rota `/pt-BR`, três execuções mobile e três desktop, categorias Performance, Accessibility, Best Practices e SEO. Medianas:

| Formato | Performance | Acessibilidade | Boas práticas | SEO | LCP | TBT | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile (3 execuções) | 100 (100/99/100) | 100 | 100 | 66 | 775 ms | 42 ms | 0 |
| Desktop (3 execuções) | 100 | 100 | 100 | 66 | 502 ms | 0 ms | 0 |

O score SEO 66 é causado pela diretiva de indexação desativada no preview, confirmada pelo Lighthouse em `is-crawlable`; não representa uma aprovação de SEO público. Sem tráfego de campo, LCP/INP/CLS p75 não são inferidos. O CLS acima é apenas a medição de laboratório.

## Acessibilidade e responsividade

- Viewports 320, 360, 768, 1280 e 1920 px: sem overflow horizontal na home. Em 320 px com texto a 200% e painel de acessibilidade aberto, a largura do documento permaneceu 320 px.
- Testados tema claro/escuro/alto contraste, controles de tamanho até 200%, redução de movimento, restauração de preferências e quatro paletas demonstrativas. O preview de tema não grava nem altera o aplicativo instalado.
- Na troca escuro→claro, o CTA secundário não interpola mais a cor de fundo; contraste final medido após a mudança: 17,71:1. A transição de borda e movimento foi preservada.
- Tab revela o link “Pular para o conteúdo”; Enter move o foco para `main#main-content`, posicionado abaixo do cabeçalho sticky. Menu de idiomas permanece visível dentro da viewport em 320 px.
- Lighthouse Accessibility: 100/100 após correção de contraste do preview e nome acessível do seletor de idioma.
- Testes realizados em Chromium/Chrome. Firefox, Safari e leitor de tela externo (incluindo NVDA) não foram executados; não se declara conformidade WCAG integral.

## Mídia, staging e gates humanos

- Capturas usadas são arquivos existentes no repositório; seus metadados não identificam a build. Nenhum vídeo real foi capturado; gravações de produto continuam pendentes e não foram substituídas por animação fictícia.
- Preview v0 disponível. Não foi criado um projeto separado de staging nem verificada a proteção de acesso do provedor; nenhum segredo ou dado pessoal é usado pelo site.
- Revisão humana de copy/legal, titularidade e direitos de marca, confirmação da origem canônica e eventual autorização de deploy público permanecem pendentes. Deploy, DNS, analytics, pagamentos e banco não foram configurados.
- Fases 2 e 3 continuam fora da fase ativa; contas/temas/blog/apoio exigem decisões e serviços aprovados separadamente.

**Decisão:** manter como “pronta para revisão técnica”, não “fase concluída” nem “pronta para produção”. O menor próximo passo para a indexação pública é o responsável confirmar uma origem HTTPS e revisar os gates legais/de marca; somente então configurar `MOON_WEB_BASE_URL` no ambiente de produção e repetir as verificações de SEO sem publicar automaticamente.
