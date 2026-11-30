# Moon Browser — execução e configuração do site

## Isolamento

O site é um projeto Next.js independente em `site/`; não altera os workspaces desktop/mobile nem executa Electron. Use `site/package-lock.json` para instalação reproduzível. O catálogo consulta a API pública do GitHub no servidor, sem token ou variável secreta.

## Variáveis e integrações

`MOON_WEB_BASE_URL` é opcional e contém somente a origem HTTPS cuja propriedade foi confirmada (sem caminho). Não preencher com domínio inferido do README. Sem essa variável, canonical não é emitido, `robots.txt` bloqueia indexação e `sitemap.xml` fica vazio. Em preview/local, manter `noindex`.

A Fase 2 usa o projeto Supabase conectado à integração do workspace. Vercel fornece `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e as credenciais server-side; `SUPABASE_SERVICE_ROLE_KEY` é usado somente por rotas Node no servidor e nunca deve aparecer no bundle do navegador, `.env.example` com valor real, logs ou blueprint. `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` encaminha confirmação/recuperação ao `/auth/callback` do preview. Confirmação de e-mail permanece obrigatória.

O schema está registrado em `supabase/migrations/`; as migrações iniciais foram aplicadas pelo conector Supabase. `theme-submissions` é privado, aceita somente operações do autor autenticado e tem limite de 8 MiB por arquivo. Não houve migração de dados. Backup, restauração, expiração de cópias e retenção ainda não foram verificados/aprovados; não habilitar lançamento público até completar esses gates.


## Instalação, desenvolvimento e validação

Em um checkout local, entre na pasta `site`, instale a partir do lockfile e use os scripts `dev`, `typecheck`, `lint`, `test` e `build` do `package.json`. `.github/workflows/moon-site.yml` executa `npm ci`, typecheck, lint, testes e build em push/PR que alterem `site/` ou o próprio workflow; usa Node 24, permissões somente de leitura e não faz deploy. O pipeline desktop existente não foi alterado. O preview desta entrega é iniciado pelo workspace do v0. Para staging/produção separados, crie projetos Vercel separados apenas após autorização; defina a raiz Vercel como `site/`, nunca publique variáveis de produção em previews e use uma origem confirmada por ambiente.

## Rollback / restauração

A Fase 2 cria dados persistentes de contas, perfis, preferências e submissões privadas. Reverter o código **não** exclui nem restaura dados do Supabase. Não há backup/restore testado, expiração de backups nem procedimento de reaplicar exclusões após restauração; retenção ainda precisa de aprovação. Não executar reset, exclusão de bucket ou migração destrutiva como rollback. Para reverter código, reverta o commit do site e mantenha a base intacta até haver procedimento de restauração aprovado. Depois confirme `robots.txt`, canonical e sitemap.
