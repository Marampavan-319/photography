# Mindful Photography

Current application: Next.js with React and TypeScript, backed by Supabase database, authentication and storage. The planned production address is a company subdomain; hosting infrastructure is not yet confirmed.

## Portals

| Portal | Entry |
| --- | --- |
| Customer | / and /customer/auth |
| Ambassador | /ambassador/auth |
| Manufacturer | /manufacturer/login |
| Admin | /admin/login |

## Repository layout

- frontend/src/app: customer pages in `(customer)` (URL-preserving route group), admin, ambassador, manufacturer and server API routes
- frontend/src/components/{customer,ambassador,manufacturer,admin,shared}: portal-specific and common UI
- frontend/src/context, data, lib, types: application state, catalogue, integration and types
- frontend/public: retained local media
- frontend/scripts: development SQL generation
- frontend/tests: backend adapter mock tests
- supabase/legacy_migrations and supabase/staged: preserved SQL history and staged scripts
- docs: historical requirements and backend review

## Local development

On the `pavan` branch, use the independent Pavan Supabase testing project `tlojhceaanyuqezczjmu` (https://tlojhceaanyuqezczjmu.supabase.co), not the shared Ganesh project. From `frontend`, copy `.env.example` to `.env.local` if it does not exist; if it already exists, update all three variables together. Obtain the publishable key and the server-only legacy service_role key from the Pavan project dashboard. Never commit private credentials. Restart the development server after changing environment variables. Existing browser sessions from Ganesh must be cleared by signing out or using a fresh browser profile.

The Pavan test database contains migrated application records and public catalogue/website media; historical private order photos still require copying. Do not use this testing project for live customer operations.

```sh
npm ci
npm run dev
```

Validation: run `npx tsc --noEmit`, `npm run build` and `npm run test:backend`. The adapter test is mocked, not a live database or browser test.

`npm run seed:catalogue:sql` regenerates staged inventory SQL locally; it does not apply it. Review the diff before committing. Do not reapply existing database migrations blindly.

## Phase 1 image architecture

Registered public catalogue and website images are resolved through the shared metadata cache and redirected to Supabase public storage. Private order photos remain private. A React client component provides a generic fallback for failed registered HTML image requests. The one-time local-image migration script was retired after removal of its input files. The retained hero image is pending dependency verification.

Production build, full browser regression and security validation remain necessary before launch.

## Historical references

- [Original consolidated requirements](docs/PROJECT_REQUIREMENTS.md)
- [Historical backend review](docs/BACKEND_REVIEW.md)

Historical documents may describe superseded portal counts or demo workflows; they are retained for traceability.
