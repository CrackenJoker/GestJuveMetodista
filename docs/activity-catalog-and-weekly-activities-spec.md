# Especificação técnica — Catálogo de actividades e actualizações semanais

## 1. Objectivo

Evoluir as Actualizações Semanais de um formulário narrativo para um sistema de planeamento, execução e prestação de contas de actividades. A implementação deve respeitar as competências estatutárias das comissões, sem impedir iniciativas extraordinárias ou colaboração entre comissões.

Documentos de referência:
- Estatutos da Juventude 2k24, artigos 18.º, 19.º e 20.º.
- DDJL — Modelos de Relatórios 2025–2026, secções sobre actividades programadas, realizadas, não realizadas e participadas.

## 2. Princípios

1. Cada comissão possui uma classificação funcional (tipo estatutário), independente do nome livre apresentado.
2. O tipo da comissão determina as actividades sugeridas no catálogo.
3. O catálogo é configurável pela Direcção: activar/desactivar sugestões, criar actividades locais e ajustar a configuração dos campos.
4. O catálogo não é uma lista de permissões rígida. Uma actividade extraordinária pode ser registada com justificação.
5. Uma actividade concreta pertence a uma actualização semanal e tem identidade própria, datas, estado, responsáveis, resultados e evidências.
6. Uma actividade pode envolver outras comissões; a comissão responsável continua a ser única para efeitos de prestação de contas. A participação das outras entidades é registada como colaboração, sem duplicar indicadores.
7. Registos históricos já existentes em weekly_updates são preservados. O texto legado continua consultável e não é apagado pela migração.

## 3. Tipos funcionais de comissão

Códigos iniciais sugeridos:
- EVANGELISM
- COMMUNICATION_INFORMATION
- FRATERNITY_ECUMENISM
- CULTURE
- SOCIAL_COMMUNITY
- RECREATION_SPORTS
- ADOLESCENTS
- OTHER

A classificação deve ser seleccionada ao criar/editar uma comissão. OTHER permite comissões locais não cobertas pela lista, com catálogo personalizado. Não inferir a classificação automaticamente apenas pelo nome.

## 4. Catálogo inicial baseado no Estatuto

### Evangelismo
- Culto de oração
- Culto de testemunho
- Estudo bíblico/doutrinário
- Debate evangelístico
- Palestra evangelística
- Retiro espiritual
- Visita a doentes
- Visita a viúvas
- Visita e acompanhamento de jovens afastados
- Campanha/actividade de evangelização
- Acção missionária

### Comunicação e Informação
- Boletim informativo
- Revista/publicação
- Jornal mural
- Cobertura e divulgação de actividade
- Distribuição de publicações
- Campanha informativa

### Fraternidade e Ecumenismo
- Encontro interdenominacional
- Intercâmbio juvenil
- Actividade de confraternização
- Parceria institucional
- Correspondência/intercâmbio de experiências

### Cultura
- Palestra cultural
- Exposição de artes
- Sessão de teatro
- Recital de poesia
- Apresentação de dança
- Apresentação musical
- Festa cultural
- Actividade de incentivo à leitura/biblioteca

### Assuntos Sociais e Comunitários
- Visita a doentes, viúvas, órfãos ou pessoas vulneráveis
- Programa de solidariedade
- Campanha de saúde pública
- Acção de alfabetização
- Acção de prevenção de males sociais
- Acção comunitária/ambiental
- Iniciativa de produção agrícola/cooperativa
- Visita a instituições sociais

### Recreio e Desporto
- Torneio desportivo
- Jogo/actividade recreativa
- Passeio
- Encontro de convívio
- Competição desportiva

> Nota local: a estrutura da Juventude da Igreja Metodista Unida nesta implementação não possui uma Comissão de Estudos e Projectos. A gestão de projectos é feita no módulo próprio da plataforma. Actividades de formação, debate ou pesquisa podem ser configuradas no catálogo da comissão competente ou em OTHER, sem criar uma comissão fictícia.

### Coordenação dos Adolescentes
- Aula/estudo temático
- Sessão de formação
- Actividade educativa
- Acompanhamento de adolescentes
- Actividade integrada num programa curricular

O catálogo é uma base inicial derivada das competências estatutárias; a Direcção poderá ajustá-lo à realidade local, mantendo a classificação e o histórico.

## 5. Modelo de dados proposto

### committees
Adicionar `committee_type_code` (enumeração validada na aplicação) e manter null temporariamente para registos existentes até classificação pela Direcção.

### activity_catalog
- id UUID
- organization_id UUID
- committee_type_code
- code
- name
- description
- activity_category (ex.: WORSHIP, FORMATION, OUTREACH, CULTURAL, SPORTS, ADMINISTRATIVE, OTHER)
- form_schema JSONB (campos específicos e obrigatoriedade)
- is_system boolean
- is_active boolean
- sort_order integer
- created_by, timestamps

Chave única por organização + comissão-tipo + code. Catálogo é isolado por organização.

### weekly_activities
- id UUID
- organization_id UUID
- weekly_update_id UUID
- catalog_activity_id UUID nullable
- activity_type_code e activity_type_name (snapshot para preservar o nome histórico)
- title, description, objective
- planned_date, actual_date
- location
- status: PLANNED, COMPLETED, POSTPONED, CANCELLED, PARTICIPATED
- responsible_participant_id nullable
- theme nullable
- speaker nullable
- presenters JSONB nullable
- outcomes, difficulties, next_steps
- status_reason nullable (obrigatório para POSTPONED/CANCELLED)
- extra_data JSONB para campos específicos configurados no catálogo
- created_by, timestamps

### weekly_activity_collaborators
- id UUID
- organization_id
- weekly_activity_id
- committee_id nullable
- project_id nullable
- collaboration_role
- unique constraints que impeçam associação duplicada.

As relações têm de validar que todos os registos pertencem à mesma organização. A entidade responsável é a fonte primária dos indicadores; colaboradores não criam cópias da actividade.

## 6. Regras funcionais

- Uma actualização semanal pode conter zero ou várias actividades enquanto estiver em rascunho/devolvida; a submissão exige conteúdo mínimo e actividades ou uma justificação narrativa explícita.
- Cada actividade pode ser planeada numa semana e realizada noutra. A actualização semanal regista a actividade reportada naquela semana; o planeamento e a execução devem manter a mesma identidade quando a actividade transita de PLANNED para COMPLETED.
- Para actividades planeadas, planned_date é obrigatória. Para COMPLETED, actual_date é obrigatória.
- POSTPONED e CANCELLED exigem motivo.
- PARTICIPATED identifica participação/representação em actividade organizada por entidade externa; deve permitir registar entidade anfitriã.
- Actividade do tipo culto mostra tema, pregador/ensinador/palestrante e apresentadores. Pregador e apresentadores são opcionais.
- O campo de culto só aparece quando o tipo/categoria de actividade exige WORSHIP; não é apresentado a todas as comissões.
- Actividades extraordinárias podem usar tipo OTHER, com justificação obrigatória.
- Alterações de actividades acompanham o estado de edição da actualização. Após submissão, ficam bloqueadas; após aprovação, conteúdo aprovado é imutável e correcções futuras seguem processo de nova versão.
- As actividades colaborativas contam uma única vez, atribuídas à comissão responsável.

## 7. Relatórios e indicadores

Derivados de actualizações aprovadas:
- actividades planeadas, realizadas, não realizadas, adiadas, canceladas e participadas;
- taxa de execução: realizadas / (actividades planeadas elegíveis) × 100;
- cultos realizados;
- actividades por comissão e por projecto;
- resultados, dificuldades e motivos de não execução;
- comparativos mensais e semestrais.

Não contar uma actividade duas vezes por ter colaboradores. Definir claramente se as actividades extraordinárias entram no denominador da taxa de execução; recomendação: apresentar programadas e extraordinárias separadamente.

## 8. Migração e compatibilidade

- Não alterar nem eliminar o conteúdo das actualizações existentes.
- Introduzir novas tabelas e campos com defaults seguros.
- Registos antigos continuam a aparecer no histórico como actualizações narrativas legadas.
- A interface nova deverá permitir consultar os registos antigos sem os converter artificialmente em actividades.
- A migração deve ser incremental e reversível quando possível.

## 9. Sequência de implementação

1. Classificação funcional das comissões + catálogo inicial por organização.
2. Tabelas e modelos para actividades e colaboração.
3. API de catálogo e actividades com isolamento multi-organização e autorização.
4. Interface para seleccionar comissão, actividade sugerida e preencher campos dinâmicos.
5. Gestão de planeamento, execução, adiamento, cancelamento e participação.
6. Revisão pelo Director, snapshots e auditoria.
7. Indicadores e relatórios mensais/semestrais.
8. Testes de integração e validação ponta a ponta.

## 10. Critérios de aceitação

- A lista de actividades muda conforme a classificação da comissão.
- Uma comissão sem classificação não recebe sugestões erradas; é solicitado classificá-la ou usar OTHER.
- Actividades extraordinárias são possíveis mediante justificação.
- Campos de culto só aparecem em actividades de culto.
- Actividades podem ter várias pessoas responsáveis/colaboradoras futuramente, sem duplicação de membros.
- Actividades colaborativas são contabilizadas uma única vez.
- Um utilizador não acede a dados de outra organização nem a comissões sem associação.
- Registos antigos permanecem intactos.
- Submissões e aprovações mantêm o workflow existente.
