# GestJuveMetodista

Plataforma multi-organização para gestão de organizações juvenis metodistas.

## Stack

- Frontend: React, TypeScript, Vite e Tailwind CSS
- Backend: Node.js, Express e TypeScript
- ORM: Sequelize
- Database: PostgreSQL
- Validation: Zod
- Tests: Vitest e Supertest

## Architecture

Monólito modular organizado por domínios, com separação MVC e camada de serviços.

## Development setup

Requirements:
- Node.js LTS
- npm
- PostgreSQL

### Environment

Copy `.env.example` to `.env` and configure the database and secrets.

### Install

```bash
npm install
```

Create the PostgreSQL database and configure `.env` as described in [docs/database-setup.md](docs/database-setup.md). Then run:

```bash
npm run migrate --workspace server
npm run seed --workspace server
npm run dev
```


The frontend and backend are developed independently in `client/` and `server/`.

## Core rules

- Each organization has isolated data and independent administration.
- Each organization has exactly one active Director.
- Participants may have an account or exist as internal records only.
- Weekly periods are configurable per organization.
- Weekly updates are submitted manually.
- All weekly updates and official reports require Director approval.
- Authorization is enforced by the backend, never only by the frontend.

## Project status

Identity foundation is in place: core identity models, initial roles/permissions catalogue, login, access-token verification, refresh-token rotation and logout. Domain modules and resource-level authorization are the next implementation phase. The repository changes have not yet been built or tested against a live PostgreSQL instance.
