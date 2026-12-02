# Moon atual com a interface Lunar

Base executável: Moon-browser v0.7.0-alpha.1 (d7b858d).
Fonte visual correta: Moon-tests-1, branch codex/lunar-ui-lab (fa56674),
conteúdo de lunar-lab.patch. A branch main e816b14 contém a interface antiga.
Branch de trabalho: codex/moon-latest-new-ui.

## Diagnóstico corrigido

P1, bug confirmado na integração anterior: o snapshot main foi tratado como a
nova UI. A workflow .github/workflows/lunar-ui-lab.yml da branch correta aplica
lunar-lab.patch a uma base Moon-browser separada; portanto o git tree da branch,
isoladamente, também apresenta a UI antiga.

O patch adiciona ui/lab/lab-chrome.ts, ui/lab/lab-presets.ts e
ui/styles/lunar-lab.css. Sua ausência causava a Home, lateral e menus diferentes
das capturas do usuário. Esses arquivos foram extraídos do patch e integrados ao
shell atual, sem substituir o backend pelo snapshot antigo.

P2, diferença de integração: a release atual despacha o atalho home.search por
#runShortcut, em vez do antigo keydown do patch. O atalho agora foca o campo
central Lunar quando visível. A toolbar conserva acessórios ao reaplicar layout.

## Resultado

Layout Lunar, horizonte, barra lateral configurável, pesquisa central, entrada
Personalizar meu Moon, menu Ferramentas e cinco presets reversíveis.
Presets usam o schema v4 e mantêm cores/wallpapers e outras preferências.
Ações ocultadas na lateral continuam acessíveis pelo menu Ferramentas.
O código do laboratório permite navegação online: o shell passa offline:false
explicitamente. Nenhuma política de bloqueio de rede, distribuição experimental,
script de simulação ou alteração de segurança do laboratório foi aplicada.
O painel de presets continua permitindo acesso ao Moon clássico.

O menu Ferramentas da versão integrada usa o nome Moon; informações offline são
condicionais à execução offline original. Captura nativa não foi adicionada nesta
correção de UI; o catálogo informa a indisponibilidade quando não há backend.

## Evidências

601 testes unitários em 96 arquivos aprovados; 35 testes de integração aprovados.
Typecheck, lint e compilação aprovados durante a correção.
Teste desktop lunar-ui.spec.ts aprovado: presets, menu, atalhos, configurações,
janela estreita e navegação HTTP em fixture local.
Capturas: deliverables/moon-lunar-integrated.png e moon-lunar-narrow.png.
Quatro testes desktop aprovados: painéis e configurações em página completa,
persistência após reiniciar, zoom nativo e fluxo completo Lunar. A navegação
showSection da integração é aplicada somente à abertura modal: aplicá-la ao
sincronizar a rota da página disparava um ciclo de atualização da mesma rota.
O teste de painéis refuta a regressão abrindo e fechando configurações em página.

Não foram alterados IPC, isolamento, atualizador ou dependências. Não houve
push, publicação ou instalação. Para executar o código atualizado: npm start.
