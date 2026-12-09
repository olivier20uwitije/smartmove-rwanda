# SmartMove Rwanda Backend

Backend foundation for the SmartMove Rwanda bus ticketing and passenger transport
management system. This repository currently contains **Phase 1 only**.

## Tech Stack

- Node.js (ES Modules)
- Express.js
- MySQL / MariaDB (existing `smartmove_rwanda` database)
- Prisma ORM
- Zod validation
- dotenv
- Helmet
- CORS
- Morgan request logging

## Requirements

- Node.js 18 or newer (verified on Node.js 24)
- MySQL 8.0+ or MariaDB 10.4+ (verified on MariaDB 10.4.32)
- An existing `smartmove_rwanda` database

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local environment file:

   ```bash
   copy .env.example .env
   ```

   Set `DATABASE_URL` with your own credentials. Never commit `.env`.

3. Introspect the existing database (already done in this project):

   ```bash
   npm run prisma:pull
   ```

4. Generate Prisma Client:

   ```bash
   npm run prisma:generate
   ```

5. Start the API:

   ```bash
   npm start
   ```

   For development with automatic restarts:

   ```bash
   npm run dev
   ```

## Environment Variables

| Variable       | Required | Default                 | Description                                  |
| -------------- | -------- | ----------------------- | -------------------------------------------- |
| `NODE_ENV`     | No       | `development`           | `development`, `test`, or `production`       |
| `PORT`         | No       | `5000`                  | HTTP port                                    |
| `DATABASE_URL` | Yes      | -                       | MySQL connection string                      |
| `CORS_ORIGIN`  | No       | `http://localhost:3000` | Comma-separated allowed origins, or `*`      |

Example:

```env
DATABASE_URL="mysql://root:YOUR_PASSWORD@localhost:3306/smartmove_rwanda"
```

If your local MySQL user has no password, omit the password:

```env
DATABASE_URL="mysql://root@localhost:3306/smartmove_rwanda"
```

## API Endpoints

Base URL: `http://localhost:5000`

| Method | Endpoint               | Description                              |
| ------ | ---------------------- | ---------------------------------------- |
| GET    | `/api`                 | API information and available endpoints  |
| GET    | `/api/health`          | Application health check                 |
| GET    | `/api/database/health` | Live MySQL/MariaDB connection check      |

### Response Format

Success:

```json
{
  "success": true,
  "message": "Request successful",
  "data": {}
}
```

Error:

```json
{
  "success": false,
  "message": "Route not found: GET /api/example",
  "data": null
}
```

### Sample Requests

```bash
curl http://localhost:5000/api
curl http://localhost:5000/api/health
curl http://localhost:5000/api/database/health
```

## Available Scripts

| Script                   | Description                          |
| ------------------------ | ------------------------------------ |
| `npm start`              | Start the API server                 |
| `npm run dev`            | Start with Node.js watch mode        |
| `npm run prisma:pull`    | Introspect the existing database     |
| `npm run prisma:generate`| Generate Prisma Client               |
| `npm run prisma:validate`| Validate the Prisma schema           |
| `npm run prisma:format`  | Format the Prisma schema             |

## Phase 1 Structure

```text
src/
  config/
    env.js                 # Loads and validates environment variables
    database.js            # Prisma client and database health checks
    cors.js                # CORS configuration
  middleware/
    error.middleware.js    # Async wrapper, 404 and centralized errors
  routes/
    index.js               # GET /api, /health, /database/health
  utils/
    response.js            # Consistent success/error responses
    logger.js              # Lightweight logger
  app.js                   # Express app configuration
  server.js                # HTTP server bootstrap and graceful shutdown
prisma/
  schema.prisma            # Introspected from the existing database
```

## Database Notes

- The existing `smartmove_rwanda` database was introspected with `prisma db pull`.
- No migrations were run and no database tables, views, triggers, or data were
  modified.
- Prisma introspected 44 models from the existing schema.
- The legacy column `user_roles.role_id` is `INT` in MariaDB while `roles.id` is
  `BIGINT`. Prisma requires relation field types to match, so the Prisma model
  maps `user_roles.role_id` as `BigInt`. The physical database column was not
  changed.
- If you run `prisma db pull` again in the future, it will regenerate
  `user_roles.role_id` as `Int` and `prisma generate` will fail. Re-apply the
  `BigInt @db.UnsignedBigInt` mapping for that field before generating the
  client.

## Security

- Required environment variables are validated at startup.
- Helmet security headers are enabled.
- CORS origins are configurable through `CORS_ORIGIN`.
- Centralized error handling avoids leaking stack traces in production.
- Database credentials are read from environment variables only.

## Scope

Phase 1 does **not** implement authentication, registration, login, user
management, roles and permissions, buses, bookings, payments, tickets, or the
frontend. Those are planned for later phases.
