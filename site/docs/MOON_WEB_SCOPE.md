# Moon Browser — escopo do site

**Revisão:** 2026-11-30 · **Repositório:** `heitgh/Moon-browser` · **Base do produto auditada:** `56aa12569b146a6704a73f8f05614630faf2e184` · **Commit do site:** `03e4cd3`.

## Fase ativa: site público informativo (Fase 1)

Este diretório implementa uma superfície web independente do runtime Electron. O escopo inclui Home, recursos com limites, downloads/releases oficiais, sobre, contribuição técnica, ajuda e documentos legais preliminares, nos idiomas `pt-BR`, `en` e `es`. Inclui demonstração visual efêmera de paleta/wallpaper; ela não grava preferências, altera o aplicativo nem exporta `.moontheme`.

A fonte de downloads é somente a API pública do GitHub para `heitgh/Moon-browser`; links de artefatos são aceitos apenas sob a origem e o caminho oficial de releases. Não há upload, autenticação, comentários, analytics, e-commerce, banco, blog publicado, catálogo comunitário, doações nem integração com a conta do visitante. Nada de credenciais ou serviços pagos foi adicionado.

## Decisões de segurança e publicação

- A alpha.7 é a última pré-release pública encontrada na API oficial em 2026-11-29. O código `alpha.8` no branch auditado **não** é apresentado como instalador disponível.
- O domínio encontrado no README/media kit ainda não teve propriedade verificada pelo `vercel` CLI nesta entrega. `MOON_WEB_BASE_URL` fica vazio por padrão; sem uma origem configurada, o app não emite canonical/sitemap indexável e `robots.txt` bloqueia indexação.
- Não foi feito deploy público, alteração de domínio/DNS, cobrança, migração de licença ou ação de publicação.
- A conta de hospedagem poderá guardar metadados de conexão em logs; a configuração e a retenção do provedor não foram verificadas. Por isso as páginas legais são identificadas como preliminares e não alegam revisão jurídica.

## Estado

**Fase 1: implementação pronta para revisão técnica; não aceita nem publicada.** Typecheck, lint, testes, build, auditoria de dependências, rotas, acessibilidade automatizada e responsividade foram executados; `MOON_WEB_VALIDATION.md` registra resultados e limites. O score SEO do Lighthouse permanece 66 porque a origem canônica não foi confirmada e o preview é intencionalmente `noindex`. Propriedade do domínio, revisão legal/da marca, validação com leitor de tela, staging separado e aceite humano continuam pendentes; deploy público não foi autorizado nem executado. Fases 2 (contas, temas comunitários/moderação) e 3 (blog/apoio/analytics opcional) não foram iniciadas. Antes de Fase 2 é necessário provisionar e aprovar um serviço de autenticação/armazenamento e confirmar retenção, titularidade, moderadores e canal privado de segurança. Fase 3 requer, além disso, conteúdo editorial e eventual destinatário de apoio aprovados. A próxima decisão é registrada em `MOON_WEB_VALIDATION.md`.

## Critérios para retomar

1. Validar a matriz em `MOON_WEB_CAPABILITIES.md` contra um instalador publicamente distribuído, não apenas contra o branch de desenvolvimento.
2. Associar uma URL de produção somente após verificação da propriedade e aprovação do responsável.
3. Revisar titularidade/nome jurídico, aviso de privacidade, termos, política de incidentes e direitos de marca/mídia antes de publicação pública.
4. Manter as fases futuras separadas, com integração e controles de acesso verificados antes de qualquer dado persistente.
