# Especificação — Relatório completo da Direcção Local da Juventude

## Objectivo

O perfil **DIRECTOR** deve conseguir gerar um relatório institucional completo da Direcção Local da Juventude, consolidado para o período escolhido e estruturado segundo o modelo oficial fornecido. O relatório não é um resumo do dashboard nem um formulário vazio.

O documento deve ser preenchido automaticamente com dados estruturados registados no GestJuveMetodista e com os textos institucionais introduzidos/validados pelos responsáveis autorizados.

## Regras obrigatórias

1. O Director gera um único modelo: **Informe/Relatório da Direcção Local da Juventude**. Não deve escolher modelos de Secretariado, Tesouraria ou Comissão.
2. O relatório consolida todas as comissões, coordenações, projectos e áreas da Direcção abrangidas pelo período.
3. Apenas actualizações semanais aprovadas entram nos indicadores e nas narrativas operacionais.
4. Actividades colaborativas contam uma única vez no total geral, mantendo a identificação de todas as entidades participantes.
5. Actividades planeadas, realizadas, adiadas, canceladas e participadas devem ser discriminadas sem confundir planeamento com execução.
6. Não gerar secções com instruções do tipo «preencher esta secção», espaços em branco artificiais ou dados inventados.
7. Se uma secção obrigatória depender de um módulo ainda não implementado ou de dados por validar, bloquear a emissão final e indicar exactamente o que falta. A pré-visualização pode mostrar a cobertura dos dados, mas não pode ser apresentada como documento final.
8. Nesta fase, o único formato de saída do Informe da Direcção será PDF. A prévia de indicadores não pode ser confundida com o documento oficial.
9. A estrutura, cabeçalho institucional, sequência e numeração das secções, tabelas, tipografia, cores, elementos gráficos e assinaturas devem seguir as orientações do PDF oficial. Não substituir o modelo por HTML genérico nem declarar uma prévia como informe final.
10. Exportação Excel/CSV não faz parte do relatório do Director; permanece restrita aos perfis Secretário Executivo e Tesouraria, com validação no backend.

## Estrutura do relatório do Director

A ordem e os títulos finais devem respeitar literalmente o modelo oficial. A estrutura funcional identificada no modelo inclui:

1. Cabeçalho institucional e identificação da Direcção Local da Juventude.
2. Título do informe e identificação da assembleia/período.
3. Texto bíblico e tema institucional.
4. Saudação e introdução.
5. Perfil/constituição da Direcção e enquadramento das comissões e coordenações.
6. Estado geral e funcional da organização.
7. Acções, programas e projectos desenvolvidos.
8. Participação, actividades conjuntas e visitas recebidas.
9. Dificuldades e constrangimentos.
10. Perspectivas, propostas e plano de continuidade.
11. Conclusão e agradecimentos.
12. Local/data e bloco de assinatura conforme o modelo.

A implementação deve preservar a disposição e os quadros específicos do ficheiro oficial, em vez de criar uma nova paginação por conveniência técnica.

## Mapeamento de dados

| Parte do relatório | Fonte no sistema | Situação |
|---|---|---|
| Período do relatório | Filtro do relatório | Existente |
| Comissões e projectos activos | Committees, Projects | Existente |
| Constituição e responsáveis | CommitteeMember, ProjectMember, ExecutiveAppointment | Parcial; validar mandato e composição histórica |
| Actividades planeadas e realizadas | WeeklyUpdate aprovado + WeeklyActivity | Existente |
| Resultados e dificuldades | WeeklyActivity e WeeklyUpdate | Parcial; garantir narrativa estruturada e consolidada |
| Actividades por comissão/projecto | WeeklyActivity + origem | Existente |
| Participações externas | WeeklyActivity status PARTICIPATED e dados do anfitrião | Parcial; validar campos e detalhe |
| Cultos/serviços | WeeklyActivity categoria WORSHIP | Existente; validar campos de tema, pregador e apresentadores |
| Reuniões e decisões | Módulo de reuniões/actas | Em falta |
| Correspondência recebida e expedida | Módulo de correspondência | Em falta |
| Presenças e frequência média | Registo de presenças por actividade/reunião | Em falta |
| Visitas recebidas | Registo de visitas/participações | Em falta |
| Estado funcional por comissão | Avaliação periódica estruturada | Em falta |
| Património/inventário | Módulo de património | Em falta |
| Informação financeira consolidada | Registos validados da Tesouraria | Em falta; não inferir de actividades |
| Tema e texto bíblico | Configuração do período/relatório | Em falta como dados institucionais estruturados |
| Data e assinatura | Dados da organização e Director | Parcial; definir responsável e data de emissão |

## Cobertura e bloqueio de emissão

A API deve devolver um relatório de cobertura, separando:
- **Disponível:** dados existentes e aprovados para o período.
- **Sem registos:** o módulo existe, foi consultado e não existem ocorrências no período.
- **Em falta:** o módulo/campo necessário ainda não existe ou não foi preenchido.
- **Pendente de validação:** existe informação, mas ainda não foi aprovada.

«Sem registos» só pode ser usado quando o módulo existe e foi efectivamente consultado. Nunca usar essa expressão para mascarar uma funcionalidade inexistente.

O Director pode guardar uma versão de trabalho e acompanhar os itens em falta. A emissão final só é permitida quando todas as secções obrigatórias estiverem cobertas ou explicitamente dispensadas por regra do modelo.

## Arquitectura de geração

- Criar um serviço de composição do relatório no backend, separado das rotas HTTP.
- Criar DTO/versionamento de dados para fixar o conteúdo aprovado que foi usado na emissão.
- Usar o documento oficial editável como template DOCX, se estiver disponível; caso contrário, reconstruir o DOCX com base no PDF oficial e validar visualmente página a página.
- Gerar DOCX com biblioteca própria de documentos Office e PDF a partir do mesmo conteúdo/layout.
- Guardar metadados da emissão: organização, período, versão, utilizador emissor, data/hora e estado.
- Manter rastreabilidade das fontes usadas em cada secção.
- Nunca alterar ou reabrir dados semanais aprovados para compor o relatório.

## Critérios de aceitação

- O Director vê apenas o modelo da Direcção.
- O documento contém dados consolidados de todas as áreas abrangidas, não apenas totais globais.
- Todas as secções e quadros do modelo estão presentes e na ordem correcta.
- As tabelas são preenchidas com os dados reais do período.
- Não existem placeholders genéricos nem campos vazios de preenchimento manual.
- Dados inexistentes são identificados antes da emissão, sem fabricar conteúdo.
- DOCX abre como documento Word real e PDF mantém paginação e formatação.
- O Director não consegue exportar CSV/Excel nem pela interface nem chamando directamente a API.
- O relatório emitido é auditável e reproduzível a partir da versão de dados registada.
