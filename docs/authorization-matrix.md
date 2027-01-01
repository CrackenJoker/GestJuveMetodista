# Matriz inicial de permissões

As permissões são verificadas no backend por código, através de `requirePermission()`. O middleware consulta a base de dados em cada operação protegida, pelo que alterações de permissões não dependem da expiração do access token.

| Permissão | Director | Vice-Director | Secretário | Tesoureiro | Secretário de Comissão | Coord. Projecto | Colaborador |
|---|---:|---:|---:|---:|---:|---:|---:|
| organization.read | ✓ | ✓ | ✓ | ✓ | — | — | — |
| organization.manage | ✓ | — | — | — | — | — | — |
| members.read | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| members.manage | ✓ | ✓ | — | — | — | — | — |
| committees.read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| committees.manage | ✓ | ✓ | — | — | — | — | — |
| projects.read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| projects.manage | ✓ | ✓ | — | — | — | ✓ | — |
| weekly_updates.create | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| weekly_updates.submit | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| weekly_updates.review | ✓ | ✓ | — | — | — | — | — |
| reports.read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| reports.generate | ✓ | ✓ | ✓ | — | — | — | — |
| users.manage | ✓ | ✓ | — | — | — | — | — |
| audit.read | ✓ | ✓ | — | — | — | — | — |\n| executive.read | ✓ | ✓ | ✓ | ✓ | — | — | — |\n| executive.manage | ✓ | — | — | — | — | — | — |

## Notas

- O Director recebe todas as permissões.
- O Vice-Director recebe permissões operacionais amplas, mas não pode gerir a organização nem aprovar no lugar do Director.
- O Tesoureiro ainda não tem permissões financeiras específicas. Estas serão definidas quando o módulo financeiro for modelado.
- Esta matriz é uma base inicial e deve ser revista com os responsáveis funcionais antes de produção.
- A permissão não substitui a autorização por recurso: o backend ainda deve confirmar se a comissão, projecto ou relatório pertence à organização e ao âmbito do utilizador.


## Gestão do Executivo

- A nomeação e o término de mandatos são exclusivos do Director (`executive.manage`).
- Director, Vice-Director, Secretário e Tesoureiro podem consultar o Executivo (`executive.read`).
- O Director é apresentado a partir do perfil `DIRECTOR` já atribuído no bootstrap.
- As nomeações guardam participante, cargo, início, fim, estado, autor e timestamps.
- Uma pessoa só pode ter uma nomeação activa no Executivo de cada organização.
- Vice-Director, Secretário e Tesoureiro são cargos únicos por organização; outros membros do Executivo podem ser vários.
- Quando o participante já possui uma conta associada, a nomeação activa atribui o perfil de acesso correspondente. Sem conta, a nomeação é registada sem criar credenciais.
