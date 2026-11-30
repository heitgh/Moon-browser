# Moon Browser — escopo do site

**Revisão:** 2026-11-30 · **Repositório:** `heitgh/Moon-browser` · **Base do produto auditada:** `56aa12569b146a6704a73f8f05614630faf2e184` · **Commit do site:** `03e4cd3`.

## Fase ativa: Fase 2 em prévia técnica

Este diretório segue independente do runtime Electron e mantém o site público da Fase 1 nos idiomas `pt-BR`, `en` e `es`. A Fase 2 agora inclui autenticação por e-mail e senha via Supabase Auth, callback/recuperação, perfil público opcional, preferências privadas e envio de pacotes `.moontheme` validados no servidor.

A conta exige confirmação de e-mail para edição pública e envio de temas. Perfis começam privados; e-mail e preferências privadas não são consultados pela página pública. Pacotes válidos são armazenados no bucket privado `theme-submissions`, vinculados ao autor e registrados em versões com estado `pending`. Nenhum arquivo é publicado, executado ou aplicado automaticamente. A galeria pública, favoritos, denúncias, fila de moderação e download não estão ativos nesta entrega.

O projeto Supabase ativo foi conectado após escolha explícita do usuário. As migrações criaram tabelas, políticas RLS e armazenamento privado; nenhum dado de usuários foi migrado, e nenhum usuário de teste foi criado. O site continua em prévia: a integração não representa aceite da Fase 2 nem autorização de publicação pública.

## Decisões de segurança e publicação

- A alpha.7 é a última pré-release pública encontrada na API oficial em 2026-11-29. O código `alpha.8` no branch auditado **não** é apresentado como instalador disponível.
- O domínio encontrado no README/media kit ainda não teve propriedade verificada pelo `vercel` CLI nesta entrega. `MOON_WEB_BASE_URL` fica vazio por padrão; sem uma origem configurada, o app não emite canonical/sitemap indexável e `robots.txt` bloqueia indexação.
- Não foi feito deploy público, alteração de domínio/DNS, cobrança, migração de licença ou ação de publicação.
- Vercel e Supabase podem registrar metadados de conexão. Retenção numérica, expiração de backups, rotina de limpeza, reaplicação de exclusões após restauração e política jurídica da comunidade ainda não foram aprovadas; as páginas legais permanecem preliminares.
- A exclusão de contas está desabilitada porque o destino dos temas publicados após exclusão não foi escolhido. `themes.owner_id` usa `ON DELETE RESTRICT` para impedir remoção silenciosa. Não há moderador provisionado; envios permanecem privados e pendentes.

## Estado

**Fase 1: pronta para revisão técnica; não aceita nem publicada. Fase 2: fundação técnica em prévia, incompleta e não aceita.** Typecheck, lint, testes, build, auditoria de dependências, rotas, acessibilidade automatizada e responsividade da Fase 1 estão registrados em `MOON_WEB_VALIDATION.md`. Supabase está conectado e o schema/RLS/bucket privado foram aplicados; auth, perfil, preferências e envio de pacotes estão implementados, mas não houve teste com conta real nem publicação. Faltam retenção numérica e rotina de limpeza/backup, política para temas publicados após exclusão, canal privado de segurança, direitos/licenças confirmados, provisionamento de moderadores, fluxo de revisão/apelação, galeria, favoritos, denúncias, download seguro e exclusão de conta. A hospedagem de preview não substitui staging protegido. Propriedade do domínio, revisão legal/da marca, validação externa de acessibilidade e aceite humano continuam pendentes; deploy público não foi autorizado nem executado. A Fase 3 (blog/apoio/analytics opcional) não foi iniciada. A próxima decisão do responsável deve resolver os gates de retenção e destino dos temas antes de habilitar exclusão ou lançamento comunitário.

## Gates pendentes antes de ativar/publicar a Fase 2

1. Aprovar a matriz de retenção com prazos numéricos, finalidade, rotina de limpeza, expiração de backups e reaplicação de exclusões após restauração.
2. Decidir o destino de temas publicados quando uma conta é excluída; manter a confirmação explícita do autor e a retirada imediata da distribuição.
3. Confirmar titularidade/licença dos assets, política de conteúdo, canal privado de segurança e moderadores; provisionar o primeiro administrador por procedimento controlado.
4. Implementar e testar revisão, rejeição com motivo, apelação, denúncia, publicação e downloads privados com URL de curta duração; nenhum destes fluxos está ativo nesta prévia.
5. Revisar política de privacidade/termos por pessoa responsável e confirmar domínio, staging protegido, restore de backup e fluxo de exclusão antes de aceitar dados reais.
6. Validar a matriz de capacidades contra um instalador público e manter a Fase 3 separada. Deploy público não foi autorizado nem executado.
