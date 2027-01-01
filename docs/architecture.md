# Arquitectura técnica inicial

## Estilo

Monólito modular com TypeScript, separação MVC e camada de serviços.

## Aplicações

- `client/`: React + TypeScript + Vite.
- `server/`: Node.js + Express + TypeScript.
- PostgreSQL como base de dados relacional.
- Sequelize como ORM e migrations versionadas.

## Regras estruturais

1. Todas as entidades organizacionais e operacionais pertencem a uma organização.
2. Uma conta pode ter associações independentes a várias organizações.
3. Um participante pode existir sem conta.
4. Cada organização tem apenas um Director activo.
5. O calendário semanal é configurável por organização.
6. A submissão semanal é manual.
7. O Director aprova todos os registos semanais e relatórios oficiais.
8. O backend é a autoridade final para autenticação e autorização.

## Segurança

- Validar variáveis de ambiente no arranque.
- Não expor segredos no repositório.
- Aplicar autorização por organização e por recurso.
- Usar transacções para operações críticas.
- Preservar auditoria e versões dos relatórios.
- Reforçar o isolamento multi-organização com constraints PostgreSQL e, numa fase seguinte, Row-Level Security.

## Base de dados

As alterações de estrutura devem ser realizadas por migrations. Não utilizar sincronização automática de schema em produção.


## Gestão de projectos

- Cada projecto pertence a uma única organização.
- A criação de projectos é reservada ao Director e Vice-Director.
- Cada projecto é criado com um coordenador activo, escolhido entre os participantes da organização.
- O coordenador gere apenas os projectos em que está nomeado como coordenador.
- Colaboradores só consultam os projectos aos quais estão associados.
- Director, Vice-Director, Secretário e Tesoureiro têm visão geral dos projectos.
- A equipa pode incluir participantes de diferentes comissões; a associação ao projecto não altera a comissão de origem.
- Estados: PLANNED, ACTIVE, PAUSED, COMPLETED e CANCELLED.
- As associações terminadas são preservadas. Uma nova participação cria um novo registo histórico.
- As actividades, actualizações semanais, aprovações e relatórios serão implementados em módulos próprios ligados aos projectos.
