# Mindful Photography

Photography commerce platform with Next.js/React/TypeScript frontend, Express/TypeScript backend and Supabase database, Auth and Storage. Current Pavan branch is an independent development/testing integration; production hosting and rollout are not confirmed.

## Portals

| Portal | Entry |
| --- | --- |
| Customer | / and /customer/auth |
| Ambassador | /ambassador/auth |
| Manufacturer | /manufacturer/login |
| Admin | /admin/login |

## Repository layout

- `frontend/src/app`: customer URL-preserving route group, Ambassador, Manufacturer, Admin and server API gateway.
- `frontend/src/components`: portal-specific/shared UI, including the responsive Stitch hero and highlights.
- `frontend/src/{context,data,lib,types}`: application state, catalogue, integration and types.
- `frontend/public`: retained media, including separate hero frame/corner artwork.
- `backend/src`: Express routes, controllers, services, middleware and configuration.
- `frontend/tests`, `backend/tests`: regression, unit and integration tests.
- `supabase/legacy_migrations`, `supabase/staged`: SQL history and staged scripts; review before applying.
- `docs`: current requirements and backend review.

## Local development

Use the Pavan branch with its independent Pavan Testing Supabase project, not Ganesh. Copy the appropriate `.env.example` files to local environment files if needed. Keep server-only gateway and service-role credentials private; never commit secrets. Configure the backend URL and matching server-side gateway keys; use the project's public URL/publishable key. The frontend defaults to port 3000 and Express to port 4000 in this development setup.

```powershell
# Terminal 1, from repository root
cd backend
npm.cmd ci
npm.cmd run build
npm.cmd run start
```

```powershell
# Terminal 2, from repository root
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:3000. For backend watch mode, use `npm.cmd run dev`. If PowerShell allows npm scripts, `npm` works equivalently. Restart services after environment changes.

Validation and current integration details: [Backend review](docs/BACKEND_REVIEW.md). Business/portal workflows: [Project requirements](docs/PROJECT_REQUIREMENTS.md).

Prices, stock, orders and sensitive business data are server/database-owned. Public catalogue images live in Supabase Storage and are loaded directly from its public cached URLs; Admin saves shared catalogue image selections in the database; private customer photos and profile avatars require authorized access. New orders have no additional GST. The hero is frontend-rendered from separate layers, not an MP4. Production launch, real payments and production-scale validation remain pending.
