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
npm run install:all
```

### Run

```bash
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

Initial foundation. Domain modules, database migrations, authentication and authorization will be implemented incrementally.
