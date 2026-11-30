# Moon Browser — execução e configuração do site

## Isolamento

O site é um projeto Next.js independente em `site/`; não altera os workspaces desktop/mobile nem executa Electron. Use `site/package-lock.json` para instalação reproduzível. O catálogo consulta a API pública do GitHub no servidor, sem token ou variável secreta.

## Variáveis

`MOON_WEB_BASE_URL` é opcional e contém apenas a origem HTTPS que teve propriedade confirmada (ex.: `https://dominio-confirmado.example`, sem caminho). Não preencher usando domínio inferido do README. Sem essa variável, metadata não produz canonical e o app envia `robots.txt` bloqueando indexação; `sitemap.xml` fica vazio. Em preview/local, manter desindexação. Não configurar uma URL de produção até confirmação do responsável.

Não há banco, upload, login, serviços de e-mail, pagamentos, analytics ou migrações na Fase 1. Por isso não há credenciais em `.env.example`.

## Instalação, desenvolvimento e validação

Em um checkout local, entre na pasta `site`, instale a partir do lockfile e use os scripts `dev`, `typecheck`, `lint`, `test` e `build` do `package.json`. `.github/workflows/moon-site.yml` executa `npm ci`, typecheck, lint, testes e build em push/PR que alterem `site/` ou o próprio workflow; usa Node 24, permissões somente de leitura e não faz deploy. O pipeline desktop existente não foi alterado. O preview desta entrega é iniciado pelo workspace do v0. Para staging/produção separados, crie projetos Vercel separados apenas após autorização; defina a raiz Vercel como `site/`, nunca publique variáveis de produção em previews e use uma origem confirmada por ambiente.

## Rollback / restauração

Fase 1 não tem dados persistentes do site. Recuperação proposta: reverter o commit do artefato do site e reconstruir/republicar somente após o gate de aprovação; confirmar `robots.txt`, canonical e sitemap depois do rollback. Nenhum backup de banco é aplicável.
