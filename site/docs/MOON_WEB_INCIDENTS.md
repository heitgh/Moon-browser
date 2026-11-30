# Moon Browser — procedimento interno de incidentes

**Estado:** procedimento proposto para revisão. Responsável, fuso, contatos privados e retenção ainda não foram confirmados. Este documento não autoriza contato externo nem promete SLA.

1. **Registrar com acesso restrito:** horário/fuso, quem recebeu, serviço/ambiente, impacto observável e fonte do alerta. Não anexar token, senha, conteúdo de abas, nota, e-mail ou arquivo de usuário.
2. **Classificar:** indisponibilidade, suspeita de segurança/privacidade, erro de download ou problema apenas no site. Identificar o responsável operacional antes de tomar decisão de produção.
3. **Conter:** pausar o catálogo/download quando a origem/artefato estiver comprometido; limitar acesso de staging; preservar evidência mínima e revogar credencial comprometida pelo procedimento do provedor. Não destruir logs/evidência.
4. **Recuperar:** corrigir ou reverter o artefato/commit afetado, validar integridade, permissões, downloads, canonical/robots e comportamento após restauração. Não rodar testes destrutivos contra produção.
5. **Comunicar:** somente após avaliação do responsável e revisão dos fatos/dados atingidos. Não revelar denunciante, credenciais nem detalhe explorável. Notificação legal/contratual depende da identidade, jurisdição e configuração de produção, ainda não confirmadas.
6. **Encerrar:** documentar decisão, efeito, recuperação e ações futuras com dados minimizados e prazo de retenção aprovado. Não manter dados indefinidamente.

## Canal disponível na Fase 1

O GitHub Issues é um rastreador público real do repositório, mas não há prova de monitoramento contínuo ou tempo de resposta. Não é canal para publicar segredos ou vulnerabilidades. `SECURITY.md` deve ser revalidado para contato privado antes de anunciar um canal de segurança; até essa confirmação, a página de ajuda explica a limitação e não pede publicação de detalhes sensíveis em issue pública.
