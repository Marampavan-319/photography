# Mindful Photography — Admin Portal Workstream

This branch is reserved exclusively for the standalone Admin Portal.

## Branch boundary
- `pavan`: Admin Portal work only.
- `main`: the Customer, Ambassador and Manufacturer application. This branch is not modified by Admin Portal work.

The Admin Portal is being developed independently. It will be selectively integrated into `main` after the other three portals are ready. Do not merge this branch as a normal full-branch merge while it contains removals of the existing portal files.

## Admin Portal scope
- Admin landing page and login
- Dashboard
- Products (including Combos)
- Orders
- Stock Management
- Customer Management
- Ambassador Management
- Manufacturer Management
- Payments and Alerts
- Histories
- Logout

## Development notes
The current branch contains the Admin Portal foundation only. Authentication, persistent data, integrations, and detailed module workflows are not yet connected. Placeholder values must not be treated as live business data.

## Run the frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000/admin`.
