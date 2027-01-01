# Configuração local da base de dados

## 1. Criar a base de dados

Com PostgreSQL instalado e em execução:

```sql
CREATE DATABASE gestjuvemetodista;
```

## 2. Configurar o ambiente

Na raiz do repositório, copiar `.env.example` para `.env` e ajustar:

- `DATABASE_URL`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`

Os segredos devem ser diferentes e ter pelo menos 32 caracteres.

## 3. Instalar dependências

```bash
npm install
```

## 4. Executar migrations

```bash
npm run migrate --workspace server
```

## 5. Iniciar a aplicação

```bash
npm run dev
```

API: http://localhost:5000/api/v1/health

Frontend: http://localhost:5173

> Nota: a migration inicial cria as tabelas de identidade, organizações, participantes, funções, permissões e configurações semanais. Os restantes domínios serão adicionados em migrations posteriores.
