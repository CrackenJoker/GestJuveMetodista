# Actualizações semanais

A API implementa rascunhos, submissão, fila de revisão exclusiva do Director e decisão de aprovação/devolução. A migration 006 cria o registo único por organização, entidade e período.

Rotas:
- GET/POST /api/v1/weekly-updates
- PATCH /api/v1/weekly-updates/:id
- POST /api/v1/weekly-updates/:id/submit
- GET /api/v1/weekly-updates/review-queue
- POST /api/v1/weekly-updates/:id/review

A primeira entrega usa um campo de texto para descrever as actividades; o registo granular de actividades e participantes, anexos privados, versões imutáveis e auditoria detalhada ficam para a etapa seguinte.