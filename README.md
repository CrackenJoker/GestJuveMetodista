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

Copy `.env.example` to `.env` at the repository root and configure the database and secrets.

### Install

```bash
npm install
```

Create the PostgreSQL database and configure `.env` as described in [docs/database-setup.md](docs/database-setup.md). Then run:

```bash
npm run migrate --workspace server
npm run seed --workspace server
npm run bootstrap --workspace server
npm run dev
```

The bootstrap command interactively creates the first organization and its Director. Before running it in PowerShell, set the initial password without displaying it:\n\n```powershell\n$secure = Read-Host "Palavra-passe inicial" -AsSecureString\n$env:BOOTSTRAP_DIRECTOR_PASSWORD = [System.Net.NetworkCredential]::new("", $secure).Password\nnpm run bootstrap --workspace server\nRemove-Item Env:BOOTSTRAP_DIRECTOR_PASSWORD\n```\n\nUse a password with at least 12 characters. The command must run only after migrations and seed. Do not commit or share the password.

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

The identity foundation includes core identity models, role-permission mapping, login, access-token verification, refresh-token rotation and logout. The first-organization bootstrap, initial role-permission matrix and database-backed permission middleware are now available. Refresh-token rotation is serialized inside a database transaction. Domain modules, automated tests and resource-level authorization remain to be implemented. See [docs/authorization-matrix.md](docs/authorization-matrix.md) for the initial access matrix. These changes have not yet been built or tested against a live PostgreSQL instance.
