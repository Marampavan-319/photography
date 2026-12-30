# Pavan integrated backend

**Target:** pavan branch and Mindful-Photography-Testing in the Pavan Supabase account only. No Ganesh, main, subha or karthi changes.

## Local configuration
- Use the ignored backend/.env for SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY. Confirm the URL is the Pavan Testing project before startup.
- Use a strong identical PORTAL_GATEWAY_KEY in the ignored frontend and backend environment files. Never place it in NEXT_PUBLIC variables or commit it.
- Frontend BACKEND_API_URL=http://127.0.0.1:4000/api/v1; backend HOST=127.0.0.1, PORT=4000, API_PREFIX=/api/v1, PAVAN_GATEWAY_ONLY=true.
- npm ci, npm run build and npm start in backend; npm ci, npm run build and npm start in frontend. Frontend localhost:3000 and backend health localhost:4000/api/v1/health.

## Runtime contracts
- Browser communicates with same-origin Next server routes; Express performs authentication, role checks, validated V2 resource dispatch and the existing Pavan Supabase RPCs/RLS.
- Real Supabase access/refresh tokens remain in role-specific HttpOnly cookies and internal server requests. A non-authenticating session handle binds browser calls to their matching session. Service-role credential is backend-only.
- Pavan gateway routes: /api/v1/portal-session, /api/v1/portal-data and /api/v1/pavan-staff; internal key required. No legacy checkout routes exposed in gateway mode.
- DB remains authoritative for catalogue pricing, GST, commission, photo rules, dispatch, stock, private photo access and idempotent test checkout. Actual payment/email integration excluded.

## Verification
- Backend: npm run typecheck; npm run build; npm test.
- Frontend: npm run lint; npm run build; run tests/*.test.cjs.
- Exercise all roles through the frontend and gateway, including wrong-role and stale-session denial, private images, test checkout and cleanup. Do not modify existing customer records.
- Load test only against authorized Pavan Testing environment after functional validation; ramp gradually and check latency/error rate and database baseline.
