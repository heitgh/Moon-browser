# moon-utilities-test

Repositório **de trabalho** das atualizações de utilidades do Moon Browser
(plano "Nova", 0.7). Separado de propósito do repositório que a equipe usa para
os testes de UI — este aqui é só das versões que o agente mexe.

> **Estado de publicação:** ainda **local**. A criação do repositório privado
> `moon-utilities-test` no GitHub e o push dependem de `gh auth login`, que não
> estava disponível quando este repositório foi montado. Assim que houver
> autenticação, `gh repo create moon-utilities-test --private` + `git push`
> levam tudo para lá sem mais nada a fazer. Nada foi enviado ao
> `heitgh/Moon-browser`.

## De onde veio

Clone da árvore de trabalho em `..\moon-browser` (que por sua vez é um clone de
`github.com/heitgh/Moon-browser`), na branch `feat/nova-omnibox-edicao`. O
`origin` foi removido: este repositório ainda não aponta para lugar nenhum.

`main` é a base intocada (`56aa125`); todo o trabalho vive em
`feat/nova-omnibox-edicao`, um commit por bloco.

## node_modules

Não está versionado (gitignore). No disco, `node_modules/` é uma **junção**
(junction do Windows) para `..\moon-browser\node_modules`, para não duplicar
644 MB e reaproveitar o binário do Electron e os prebuilds do `better-sqlite3`
que já funcionam. Num clone de verdade (por exemplo depois do push para o
GitHub), rode `npm ci` para reinstalar.

## Como testar

```powershell
npm run typecheck
npm run lint
npm run test:unit
npm run test:integration
npm run test:electron-storage
npm run compile
# E2E: use 1 worker; em paralelo a subida de varias instancias do Electron e fragil
$env:PLAYWRIGHT_BROWSERS_PATH = "D:\Moon-Update\.cache\playwright"
npx playwright test --workers=1
```

**`npm run quality` não fecha inteiro** por causa do degrau morto
`native:electron` (`electron-rebuild`): o `better-sqlite3` 13 já traz prebuild
N-API e carrega no Electron sem rebuild, provado pelo `test:electron-storage`.
Decisão pendente do usuário sobre remover esse degrau.

## O que já está aqui (um commit por bloco, sobre a base `56aa125`)

| Bloco | Commit | O que faz |
|---|---|---|
| A1 / SEC01 | `dc975c8` | só o frame principal escreve a barra de endereço |
| B1 | `02726ac` | buscar na página (Ctrl+F) |
| A5 / SEC05 | `be126ce` | URL citada pelo Research sem query nem fragmento |
| B6 | `bb8f1b9` | teclado e foco na faixa de abas e na Central |
| omnibox | `18fde2e` | a barra de endereço não apaga o que está sendo digitado |
| A4 | `bbbd861` | AdBlock não baixa listas sem consentimento |
| B2 | `45b8c5c` | atalhos padrão completos num catálogo único |
| B4 | `439df06` | navegador padrão + entrega de links externos |
| B5 | `9eb37c0` | imprimir com Ctrl+P + trava de regressão do PDF |

As evidências de cada bloco estão em `..\evidencias\` (fora deste repositório, no
disco de trabalho), e os relatórios no AI-Brain em
`D:\AI-Brain\relatorios\moon-nova\`.

## Verificação por clone limpo

Este repositório já provou o seu valor: o clone fresco pegou um erro de tipo do
B5 que o `tsc` em `moon-browser` mascarava com estado incremental. Quando a
verificação divergir entre os dois, **este aqui é a fonte de verdade**, porque
não carrega cache de sessão.
