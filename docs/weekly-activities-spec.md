# Especificação — Actividades e Actualizações Semanais

## Objectivo

Permitir que comissões e equipas de projectos registem o trabalho realizado por período semanal, submetam a actualização ao Director e mantenham um histórico auditável das decisões.

## Regras funcionais

- Uma actualização pertence a uma organização e a um período semanal configurado nessa organização.
- A actualização é submetida por uma comissão ou por um projecto; não se cria uma segunda actualização para a mesma entidade e período.
- O responsável autorizado pode criar e editar rascunhos.
- Estados: DRAFT, SUBMITTED, APPROVED e RETURNED.
- Depois de submetida, a actualização fica bloqueada para edição pelo autor até ser devolvida.
- O Director pode aprovar ou devolver, sendo obrigatório um comentário na devolução.
- Uma actualização aprovada não é editada nem apagada; correcções posteriores devem gerar uma revisão/versão, preservando o conteúdo aprovado.
- Submissões fora do prazo são aceites e assinaladas como tardias.
- O Director consulta todas as actualizações da sua organização; os responsáveis consultam apenas as entidades pelas quais respondem.
- Todas as submissões, decisões e alterações relevantes ficam registadas com autor, data/hora e motivo.
- Relatórios mensais e semestrais devem ser derivados apenas de actualizações aprovadas e evitar dupla contagem de actividades associadas a mais de uma entidade.

## Conteúdo de uma actualização

- Período semanal (datas calculadas a partir das definições da organização).
- Comissão ou projecto a que respeita.
- Resumo das actividades realizadas.
- Actividades individuais (título, descrição, data, local opcional e participantes).
- Resultados alcançados.
- Dificuldades/constrangimentos.
- Próximas acções e objectivos.
- Anexos opcionais, armazenados de forma privada e validados no servidor.

## Fluxo

1. Responsável cria rascunho.
2. Responsável preenche actividades, resultados, dificuldades e próximos passos.
3. Responsável submete.
4. Director aprova ou devolve com comentário.
5. Em caso de devolução, responsável corrige e submete novamente.
6. A aprovação fecha a versão submetida; qualquer correcção posterior cria nova versão.

## Modelo de dados proposto

- weekly_periods: organização, data inicial/final, prazo de submissão e estado do período.
- weekly_updates: organização, período, tipo/ID da entidade (comissão ou projecto), autor, estado, resumo, resultados, dificuldades e próximos passos.
- weekly_activities: actualização, título, descrição, data e local opcional.
- weekly_activity_participants: actividade, participante e papel opcional.
- weekly_update_reviews: actualização/versão, revisor, decisão, comentário e timestamp.
- weekly_update_versions: número da versão e snapshot imutável do conteúdo submetido/aprovado.
- audit_events: registo das operações e alterações relevantes.

## Critérios de aceitação

- Um responsável não consegue consultar nem alterar actualizações de outra organização ou de uma entidade que não lhe foi atribuída.
- Não é possível submeter duas actualizações para a mesma entidade e período.
- Um utilizador sem permissão não consegue aprovar ou devolver.
- Uma devolução exige comentário.
- Uma actualização aprovada não pode ser alterada directamente.
- Submissões tardias ficam sinalizadas.
- Todas as decisões ficam auditadas.
- Os testes cobrem autorização, transições de estado, unicidade, submissão tardia e isolamento multi-organização.

## Implementação por etapas

1. Períodos semanais configuráveis e migration.
2. API e modelos de actualizações/actividades.
3. Regras de autorização e transições de estado.
4. Interface de criação, edição e submissão.
5. Caixa de revisão do Director.
6. Histórico, versões e auditoria.
7. Testes de integração e validação ponta a ponta.
