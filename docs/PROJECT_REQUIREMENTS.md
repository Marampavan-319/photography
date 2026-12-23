> Historical consolidated requirements; current setup is in the [root README](../README.md). Historical statements are preserved for traceability.

# Mindful Photography — Consolidated Project README

> **December 22 backend update:** The current Next.js UI is now connected to Supabase for catalogue variants, shared customer/admin/manufacturer orders, role-based authentication, stock, cart, support and private order photos. See [BACKEND_REVIEW.md](BACKEND_REVIEW.md) for setup, tests and remaining production limitations. The historical requirements below are retained for context.


**Project:** Mindful Photography
**Application:** Photography-focused commerce platform
**Portals:** Customer, Ambassador, Manufacturer
**Separate Admin Portal:** None
**Technology decisions:** Not finalized

This is the single consolidated Markdown reference for the project. It brings together the repository overview, portal requirements and workflows, architecture, backend domain boundaries, testing guidance, frontend setup, implementation status, security rules, and the original detailed requirements. The source documents are preserved in the appendices below so that no original requirements or instructions are lost.

## 1. Project overview

Mindful Photography connects customers, approved ambassadors, and manufacturer operations through one application.

- **Customer:** discovers published products and visual content, manages an account, favourites and cart, uploads reference photographs when required, places orders, follows order progress, and contacts support.
- **Ambassador:** applies for approval, receives an assigned referral identity, shares approved promotional content, views permitted referral/order information, and checks commission and payout records.
- **Manufacturer:** reviews orders and photographs, coordinates production, quality checks, packaging and dispatch, manages ambassador applications and referral identities, reviews commission/payout records, handles support, and views operational reports.

There are exactly three portals. Administrative and operational responsibilities are handled inside the Manufacturer Portal according to assigned staff permissions.

## 2. Repository layout

```text
photography_appplication/
├── README.md                 # Single consolidated project reference
├── .gitignore
├── frontend/                 # Existing Next.js application
│   ├── package.json
│   ├── package-lock.json
│   ├── next.config.ts
│   ├── public/
│   └── src/
│       ├── app/              # Routes and portal pages
│       ├── components/       # Shared and feature UI
│       ├── context/          # Shared client-side state
│       ├── data/             # Catalogue and demo data
│       ├── lib/              # Helpers and portal logic
│       └── types/            # Shared type definitions
├── backend/                  # Planned backend boundaries/scaffold
│   └── src/modules/          # Future domain modules
└── docs/                     # Reserved for future supporting documents
```

The frontend and backend folders remain in place. This documentation cleanup removes Markdown files from inside those folders, not application source code or folder contents.

## 3. Run the frontend

From a terminal:

```bash
cd frontend
npm install
npm run dev
```

Then visit `http://localhost:3000`.

The current frontend is a demonstration application. Some authentication, cart, profile, order, referral, and payment interactions use browser-side state, hardcoded sample data, or simulated actions. The demo payment flow does not charge money. A successful UI interaction does not prove server persistence.

## 4. Portal entry points and access

| Portal | Entry point / route reference | Access |
|---|---|---|
| Customer | Public website; current customer authentication includes `/customer/auth`, with legacy `/auth` redirect | Public browsing; customer authentication for private account features and ordering |
| Ambassador | Separate restricted login; current frontend route `/ambassador/auth`; original requirements also refer to `/ambassador/login` | Approved and active ambassadors |
| Manufacturer | Separate restricted login at `/manufacturer/login` | Authorized manufacturer personnel |

Route names in the original product overview were illustrative. Compatibility redirects may exist; preserve working links when changing routes.

Authentication checks credentials, account status, and role/permissions. A private URL is not authorization. Every protected operation must verify the authenticated account, role, status, ownership, and record-level permissions server-side. Separate login pages do not require three unrelated authentication systems.

## 5. Customer portal requirements

- Public homepage, navigation, published products, photographs and videos.
- Product detail pages with descriptions, images, prices, options, and requirements.
- Search, filtering, sorting, and discovery of published content.
- Customer registration, login, logout, profile management, permitted personal details, saved addresses, and password recovery/verification when implemented.
- Private favourites and cart; quantity changes and item removal.
- Availability checks and order summary before checkout.
- Reference-photo upload when required: file type/size/basic image validation, preview, association with the customer and order item, private access, and business-defined replacement rules.
- Checkout, delivery address, order review, and final amount.
- Payment initiation and verified payment result; pending/failed states and receipts where supported. Current demo does not charge money.
- Own order history and progress updates. Suggested stages: Order Created; Payment Pending/Confirmed; Order Review; Photograph Review (if required); Ready for Manufacturing; Under Manufacturing; Quality Check; Ready for Dispatch; Shipped; Delivered; Completed.
- Eligible post-purchase reviews and ratings, subject to moderation.
- Support enquiries, complaints, and relevant order/payment/photograph/production/dispatch/delivery/refund notifications.

Customer flow: browse → search/open product → select product/options → upload and validate required photograph → add to cart → review cart → login/register → delivery address → review order/amount → payment → verified confirmation → track fulfilment → delivery/completion → eligible review or support enquiry.

## 6. Ambassador portal requirements

- Application submission through the designated business process.
- Manufacturer review: approve, reject, or request more information; activate approved accounts.
- Separate login; credentials and approved/active status checked.
- Dashboard with permitted referral activity, referred orders, and commission summaries.
- Profile viewing and permitted updates.
- Manufacturer-assigned referral link/code/QR identity; ambassadors can view, copy, and share it but cannot independently change the official identity.
- Approved promotional product information and content; no changing official prices or product information.
- Referral attribution under finalized rules; view permitted referral and order references/status/eligible sale information.
- No unrestricted access to customer addresses, payment credentials, or uploaded photographs.
- Commission eligibility and records controlled by manufacturer-authorized staff; display pending/approved/available/paid states as applicable.
- Payout request submission when eligible; manufacturer review, processing, rejection/hold status, and payout history.
- Notifications for application, activation, referrals, eligible orders, commissions, and payouts.

Ambassador flow: application → manufacturer review → approval/activation → referral identity assigned → login → share approved content and referral identity → customer visit and attribution → eligible order → commission eligibility review → commission record → payout request → manufacturer decision → ambassador sees payout status.

## 7. Manufacturer portal requirements

- Restricted login and permission-aware dashboard.
- Internal staff access limited by responsibility; operations and finance personnel need different access.
- **Catalogue is read-only in this portal.** Catalogue creation, editing, deletion, images, descriptions, and price changes are handled by the development/catalogue-management responsibility.
- Customer records and order history only as needed for authorized operations.
- Ambassador application review, approval/rejection, activation/suspension where permitted, referral identity assignment, referral reporting, commission rules, and payout review.
- Order intake and review: products, quantities, instructions, photo requirements, payment status; hold and request clarification when incomplete; accept when requirements are satisfied.
- Reference-photo review and private access for personnel who need the files for production.
- Manufacturing job creation/assignment, specifications, progress, and issue recording.
- Quality inspection, recorded outcomes, and rework loop.
- Packaging, dispatch details, shipment status, delivery progress, and completion.
- Payment status and transaction references; verified payment required before marking paid; failed/pending/refunded records and authorized refund adjustments.
- Commission eligibility and approval, payout request decisions, and processing records.
- Customer enquiries/complaints, clarification, and recorded decisions.
- Permission-controlled reports: customers, orders, sales, production, delays, quality/rework, referrals, commissions/payouts, payments/refunds, and support.

Manufacturer fulfilment flow: receive order → review order/payment/photograph → hold and contact customer if incomplete → accept and create production job → manufacture → quality inspection → rework if failed → package → dispatch → update delivery → confirm delivery. Referral and commission workflow runs alongside: record attribution → check eligibility → record commission → review payout request → process or reject/hold.

## 8. How portals connect

| Connection | Data/workflow |
|---|---|
| Manufacturer → Customer | Published product data and customer-facing order progress |
| Manufacturer → Ambassador | Application decisions, activation, assigned referral identity, commission and payout decisions |
| Ambassador → Customer | Shared approved promotional content and assigned referral link/code |
| Customer → Manufacturer | Orders, payment result, required reference photographs, support requests |
| Customer → Ambassador | Valid referral attribution associates eligible orders with the ambassador |
| Manufacturer → Ambassador | Commission and payout status visible to the relevant ambassador |

Shared rules: customers see only their own private records; ambassadors see only their own permitted referral/commission information; customer photos and sensitive payment details are not exposed to ambassadors; manufacturer users require explicit permissions; catalogue access remains read-only in the Manufacturer Portal; important order/payment/commission/payout changes should be recorded.

## 9. Backend architecture and planned modules

The backend is currently a scaffold/documentation boundary, not a live API or connected database. No backend framework, database driver, payment SDK, or cloud-storage SDK has been selected.

Planned domain modules:
- Authentication — sign-in, sessions, password reset, role and account-status checks.
- Customers — profiles and addresses.
- Catalogue — catalogue read operations and controlled catalogue maintenance outside Manufacturer Portal.
- Orders — order creation, status history, cancellation eligibility.
- Uploads — secure reference-photo upload and private access.
- Ambassadors — applications, approvals, referral identities, attribution.
- Commissions — eligibility, calculation records, balances, payout history.
- Manufacturing — production progress, quality checks, rework.
- Payments — payment records, reconciliation, refunds after provider decisions.
- Support — enquiries, complaints, response status.
- Notifications and Reporting — operational notifications, summaries, exports.

Each module owns its contract, validation, authorization rules, business logic, persistence access, and tests. Keep transport handlers separate from domain rules and external-provider adapters. Start as a modular monolith; split into microservices only when demonstrated operational needs justify it.

## 10. Data ownership and security

- Customers access only their own profile, addresses, orders, uploads, reviews, and support records.
- Ambassadors access only their own profile, referral attribution, permitted referred-order fields, and commission records.
- Manufacturer users access only operational data allowed by explicit permissions.
- Server-side checks enforce authentication, role, account status, ownership, and record-level authorization on every protected request.
- Referral codes are not identity or authorization proof.
- Reference photographs are private by default and accessible only to authorized order participants.
- Payment provider handles payment credentials; retain transaction references and statuses, not raw card details.
- Secrets belong in environment configuration, never source control.
- Do not treat browser-side demo state as production persistence.

## 11. Backend testing plan

Add unit, integration, API-contract, role/ownership authorization, upload-security, and end-to-end workflow tests as modules are implemented. Cover all three portal permission boundaries. Include tests for cross-customer access, cross-ambassador access, private customer data exposure, inactive ambassador access, manufacturer permissions, upload validation/private access, and valid order/payment/referral/commission/payout transitions.

## 12. Current implementation versus target

Implemented today: an existing frontend with simulated workflows, browser-side persistence, and sample/demo data. The backend folder describes intended module boundaries but has no live API, database connection, real authentication, payment processing, file storage, courier integration, or commission transfer.

Future work includes backend implementation, API contracts, database migrations, secure uploads, server-side authentication/authorization, payment integration, courier integration, commission/payout implementation, and end-to-end tests.

## 13. Decisions still open

1. Product catalogue structure, groupings, and final product information.
2. Payment methods, payment verification, and refund policy.
3. Referral attribution validity duration and conflict handling.
4. Commission rate, eligible order amount, and when commission becomes available.
5. Minimum payout, payout schedule, and payout methods.
6. Cancellation, replacement, and return rules.
7. Delivery charges, coverage, and status update process.
8. Manufacturer staff roles and exact permissions.
9. Products requiring reference photographs and upload/replacement rules.
10. First-release notification and support channels.
11. Backend framework and hosting.
12. Database and deployment topology.
13. Payment provider and courier provider.
14. Photograph-retention rules.

Keep these pending until the business confirms them. Do not silently assume decisions.

## 14. Next.js development notes retained from the former frontend agent file

The former frontend agent instructions stated that this project uses a Next.js version with breaking changes. Before writing code, read the relevant guide in `node_modules/next/dist/docs/` resolved from the frontend directory; in a monorepo, the Next.js package may not be visible from the repository root. Heed deprecation notices.

The former file also stated that the agent guidance block is written/re-added by `next dev`, and referenced `node_modules/next/dist/server/lib/generate-agent-files.js` as the generator. Next.js upgrade reminders emitted during `next dev` or `next build` belong to the `experimental.agentUpgrade` workflow. Follow those reminders while respecting project-owner instructions declining upgrades. Because the agent file is being removed as part of this documentation consolidation, a future development run may regenerate it depending on the installed Next.js version/configuration.

---

## Appendix A — Original detailed product requirements

The following is the full original detailed functional overview, including its portal descriptions, feature lists, and flowcharts. It is preserved here as source material, in addition to the consolidated sections above.

# MindFul Photography

## Three-Portal Application Overview

**Project:** MindFul Photography
**Application structure:** Customer Portal, Ambassador Portal, Manufacturer Portal
**Document purpose:** Product overview, portal functions, access rules, workflows and portal interconnections
**Status:** Functional overview for review
**Technology decisions:** Not finalized

---

## 1. Project Overview

MindFul Photography is a photography-focused commerce platform that connects customers, approved ambassadors and the manufacturer through one shared business application.

Customers use the public website to discover products and visual content, place orders, upload reference photographs when required, make payments and track fulfilment.

Approved ambassadors promote the business using assigned referral links or codes. They can monitor referral activity, eligible orders and commissions.

The Manufacturer Portal is the restricted operational portal. It handles customer orders, photograph review, production, quality checks, packaging, dispatch, ambassador approval, referral assignment, commission records, payouts, customer support and business reporting.

The application has **exactly three portals**. There is no separate Admin Portal. Administrative and operational responsibilities are handled within the Manufacturer Portal according to assigned permissions.

### Main objectives

- Give customers a clear way to discover and purchase products.
- Support customer photograph uploads when a product requires them.
- Allow approved ambassadors to promote products and receive eligible commissions.
- Give the manufacturer a coordinated view of orders and fulfilment.
- Connect referral attribution, orders and commission records.
- Protect customer, ambassador and business information through appropriate access permissions.
- Keep the application understandable and expandable as business requirements develop.

---

## 2. Portal Access, Login and Authorization

The three portals have separate entry points. Users do not choose a portal from a common portal-selection page.

| Portal | Entry point | Access |
|---|---|---|
| Customer | Public website and customer login | Anyone can browse. Customers register or log in for account-specific features and ordering. |
| Ambassador | Separate private Ambassador login link | Approved and active ambassadors only. |
| Manufacturer | Separate private Manufacturer login link | Authorized manufacturer personnel only. |

Illustrative page paths (not deployed links):

- Customer login: `/login`
- Ambassador login: `/ambassador/login`
- Manufacturer login: `/manufacturer/login`

### How authentication works

1. A user opens the login page for the relevant portal.
2. The user enters their credentials.
3. The application verifies the credentials.
4. The application checks the account status and assigned role or permissions.
5. If the account is authorized for that portal, the user is redirected to its dashboard.
6. If credentials are invalid, the login is rejected.
7. If credentials are valid but the account does not have the required role or status, portal access is denied.

**Important:** A private link is not a security boundary by itself. Authentication and server-side authorization are still required. Protected pages and actions must check permissions, even if a person manually enters a portal URL.

The three pages may share one authentication system. Separate login pages do not require three unrelated account systems.

---

## 3. Customer Portal

### Purpose

The Customer Portal is the public-facing shopping experience. Visitors can explore published content without signing in. Customers must authenticate before accessing private account information and completing account-based ordering.

### Main functions and how they work

#### 3.1 Public homepage and navigation
- Displays the business identity, featured content, published products, photographs and videos.
- Provides navigation to product discovery, search, customer login, profile and cart.
- Public visitors can browse without an account.

#### 3.2 Product and visual-content browsing
- Displays products and other content published for customers.
- Product pages show available descriptions, photographs, videos, prices, options and relevant requirements.
- Customers can open a product to see its details before deciding to purchase.
- The actual catalogue structure and product groupings are controlled by the business and can be finalized separately.

#### 3.3 Search and discovery
- Customers enter a product or content search term.
- The application displays matching published results.
- Customers can use available filters and sorting options.
- Unpublished or restricted content is not shown in ordinary customer results.

#### 3.4 Customer registration, login and profile
- New customers can create an account through the public customer registration flow.
- Existing customers can log in and log out.
- Customers can manage permitted personal details and saved delivery addresses.
- Password recovery and account verification can be provided.
- Each customer can access only their own profile and private records.

#### 3.5 Favourites
- A logged-in customer can save products for later.
- The customer can view and remove saved items.
- Favourites are private to that customer.

#### 3.6 Shopping cart
- Customers add selected products to their cart.
- They can review items, quantities, options and displayed prices.
- They can change quantities or remove items.
- The application checks availability and calculates the order summary before checkout.

#### 3.7 Reference photograph upload
- If a product requires a customer photograph, the customer uploads it at the required stage.
- The application checks permitted file type, size and basic image requirements.
- The customer can preview the upload and correct invalid or missing files.
- The photograph is associated with the relevant customer and order item.
- Original uploads should be preserved and made available only to authorized people who need them for order review or production.
- Replacement rules depend on the order's processing stage and business policy.

#### 3.8 Checkout and delivery details
- The customer reviews cart items and customization details.
- The customer selects or enters a delivery address.
- The application calculates the final order summary, including applicable charges.
- Required photograph and order information must be complete before the order can proceed.

#### 3.9 Payment
- The customer initiates payment for the reviewed order.
- The application records the verified payment result.
- Successful payment allows the order to move to the next applicable processing stage.
- Failed or pending payments are shown clearly and can be handled according to the finalized payment policy.
- Customers can view their own payment records and receipts where supported.

#### 3.10 Order history and tracking
- Customers can view their own orders and order details.
- The application displays relevant order, production, dispatch and delivery status updates.
- Customers can view associated products and their own uploaded reference photographs.
- Cancellation, return and refund actions are available only when permitted by business rules.

Suggested order progress (the exact stages may vary by product):

1. Order Created
2. Payment Pending / Payment Confirmed
3. Order Review
4. Photograph Review, when required
5. Ready for Manufacturing
6. Under Manufacturing
7. Quality Check
8. Ready for Dispatch
9. Shipped
10. Delivered
11. Completed

#### 3.11 Reviews and ratings
- Eligible customers can submit a rating and review after receiving a product.
- The application checks whether the customer is eligible to review the purchase.
- Reviews are displayed according to the business's moderation rules.

#### 3.12 Customer support and notifications
- Customers can view help information and submit enquiries or order-related complaints.
- Relevant updates can include order confirmation, payment status, photograph issues, production progress, dispatch, delivery and refund status.
- Support history should be associated with the relevant customer or order where appropriate.

### Customer Portal flowchart

```mermaid
flowchart TD
    A([Open Public Website]) --> B[Browse Published Products and Visual Content]
    B --> C[Search or Open Product Details]
    C --> D[Select Product and Options]
    D --> E{Reference Photograph Required?}
    E -->|Yes| F[Upload and Validate Photograph]
    F --> G{Upload Valid?}
    G -->|No| F
    G -->|Yes| H[Add to Cart]
    E -->|No| H
    H --> I[Review Cart]
    I --> J{Logged In?}
    J -->|No| K[Customer Login or Registration]
    K --> L[Select or Add Delivery Address]
    J -->|Yes| L
    L --> M[Review Order and Final Amount]
    M --> N[Initiate Payment]
    N --> O{Payment Verified?}
    O -->|No| P[Show Payment Status and Resolve or Retry]
    P --> N
    O -->|Yes| Q[Order Confirmation]
    Q --> R[View Order History and Track Progress]
    R --> S[Delivery and Completion]
    S --> T[Submit Eligible Review]
    R --> U[Contact Customer Support]
```

---

## 4. Ambassador Portal

### Purpose

The Ambassador Portal is for approved representatives who promote the business and its products through their permitted networks, institutions, events or other approved locations.

Ambassadors receive a referral identity from the Manufacturer Portal. They do not create or change their own referral code or link.

### Main functions and how they work

#### 4.1 Application, approval and activation
- A prospective ambassador submits an application through the business's designated application process.
- The Manufacturer Portal receives the application for review.
- Authorized manufacturer personnel approve, reject or request additional information.
- An approved applicant's account is activated.
- Only approved and active accounts can use the Ambassador Portal and generate eligible referrals.

#### 4.2 Ambassador login and dashboard
- The ambassador opens the separate private login page.
- Credentials are verified and the account's approved status is checked.
- An authorized ambassador is redirected to the Ambassador Dashboard.
- The dashboard summarizes referral activity, referred orders and commission information.

#### 4.3 Profile management
- Ambassadors can view and update permitted personal details.
- They can view their account status and assigned referral identity.
- Sensitive approval, commission-rule and payout controls remain with authorized manufacturer personnel.

#### 4.4 Referral link, code and QR identity
- The Manufacturer Portal assigns a unique referral identity after approval.
- Depending on the final business decision, this may include a referral link, referral code or QR code.
- The ambassador can view, copy and share the assigned identity.
- The ambassador cannot independently generate or edit the official identity.

#### 4.5 Product promotion
- Ambassadors can view products and promotional content approved for sharing.
- They can use the provided descriptions, photographs, videos and campaign material.
- They share the content with their assigned referral identity.
- Ambassadors cannot change official product prices or business-approved product information.

#### 4.6 Referred customer and order tracking
- When a visitor arrives through a valid referral link or uses an accepted referral code, the application records referral attribution according to the finalized rules.
- If the visitor places an eligible order, the order can be associated with the ambassador.
- Ambassadors can view permitted referral and order information, such as referral reference, order reference, relevant order status and eligible sale amount.
- Ambassadors do not receive unrestricted access to customer addresses, payment credentials or uploaded photographs.

#### 4.7 Commission management
- The application checks whether an attributed order meets the commission eligibility rules.
- Authorized manufacturer personnel control the commission rules and review or approve commission records.
- The ambassador can view pending, approved, available and paid commission amounts, as applicable.
- Cancelled, refunded or otherwise ineligible orders are handled according to the finalized commission policy.

#### 4.8 Payout requests
- An ambassador can submit a payout request when the account meets the applicable requirements.
- The Manufacturer Portal reviews the request.
- The request may be approved, rejected or held for clarification.
- When a payout is processed, its status and history are updated for the ambassador.

#### 4.9 Notifications
Ambassadors may receive updates about application status, account activation, referral activity, eligible orders, commission changes, payout requests and completed payouts.

### Ambassador Portal flowchart

```mermaid
flowchart TD
    A([Prospective Ambassador]) --> B[Submit Application Through Designated Process]
    B --> C[Manufacturer Reviews Application]
    C --> D{Approved?}
    D -->|No| E[Reject or Request More Information]
    E --> F[Notify Applicant]
    D -->|Yes| G[Activate Ambassador Account]
    G --> H[Assign Unique Referral Identity]
    H --> I[Share Private Ambassador Login Link]
    I --> J[Ambassador Login]
    J --> K{Credentials Valid and Account Active?}
    K -->|No| L[Reject Access]
    K -->|Yes| M[Ambassador Dashboard]
    M --> N[View and Share Assigned Referral Identity]
    M --> O[View Approved Promotional Content]
    O --> N
    N --> P[Customer Visits Through Referral]
    P --> Q[Referral Attribution Recorded]
    Q --> R[Customer Places an Order]
    R --> S[View Permitted Referred Order Details]
    S --> T[Manufacturer Checks Commission Eligibility]
    T --> U{Eligible?}
    U -->|No| V[No Commission or Commission Held]
    U -->|Yes| W[Commission Calculated and Recorded]
    W --> X[Ambassador Views Commission]
    X --> Y[Submit Payout Request]
    Y --> Z[Manufacturer Reviews and Processes Request]
    Z --> AA[Ambassador Views Payout Status]
```

---

## 5. Manufacturer Portal

### Purpose

The Manufacturer Portal is the restricted central operational portal. It connects customer orders, ambassador management, production, delivery, financial records and business reporting.

There is no separate Admin Portal. Administrative and operational responsibilities are contained within this portal and can be restricted through internal staff permissions.

### Main functions and how they work

#### 5.1 Manufacturer login and dashboard
- Authorized manufacturer personnel receive the private Manufacturer login link.
- The application verifies credentials, account status and manufacturer permissions.
- Authorized users are redirected to the Manufacturer Dashboard.
- Dashboard information is displayed according to the user's assigned permissions.
- The dashboard can summarize orders, customers, ambassadors, production status, payments, commissions, payouts and enquiries.

#### 5.2 Internal staff access and permissions
- The business can provide access to authorized personnel who need to perform manufacturer operations.
- Access should be limited according to responsibilities.
- For example, operations personnel need order and production information, while finance personnel need payment and payout records.
- Staff should not automatically receive unrestricted access to every customer or financial record.

#### 5.3 Product viewing and catalogue boundary
- Manufacturer personnel can view published product information needed for order processing.
- **Product catalogue creation, editing, deletion, images, descriptions and price changes are handled by the development/catalogue-management responsibility, not by the Manufacturer Portal under the current agreed scope.**
- The Manufacturer Portal has view-only product access.
- Published product information is displayed in the Customer Portal and, when approved, in the Ambassador Portal.

#### 5.4 Customer management
- Authorized personnel can search and view customer records needed for business operations.
- They can review relevant order history and support enquiries.
- Access to personal information is limited to what the staff member needs for their assigned work.
- Account actions such as suspension or reactivation are available only if granted to an authorized role.

#### 5.5 Ambassador management
- Authorized personnel review submitted ambassador applications.
- They approve, reject or request additional information.
- They activate or suspend ambassador accounts as permitted.
- They assign referral links, codes or QR identities.
- They can view referral activity and ambassador performance.
- They control approved commission rules and review payout requests.

#### 5.6 Order management
- New customer orders appear in the Manufacturer Portal.
- Operations personnel review order details, ordered products, quantities, customer instructions, photograph requirements and payment status.
- If information is incomplete or unsuitable, the order can be held while clarification is requested.
- When requirements are satisfied, the order is accepted and moved into fulfilment.
- Order status changes are reflected in the Customer Portal.

#### 5.7 Photograph review
- Authorized personnel review customer-uploaded photographs when the product requires them.
- They check whether the photograph meets the product's requirements.
- If the photograph is unsuitable or missing, the customer is asked to provide a replacement or clarification.
- Approved photographs are made available only to authorized personnel who need them for production.

#### 5.8 Manufacturing coordination
- An accepted order is prepared for production.
- A manufacturing job is created and assigned to the responsible personnel.
- Assigned staff receive the relevant product specifications and approved photograph references.
- Production progress and issues are recorded.
- Completed work is sent for quality inspection.

#### 5.9 Quality control
- The completed product is checked against the order requirements.
- If it passes inspection, it moves to packaging.
- If it fails, it returns for correction or rework.
- Inspection outcomes and notes are recorded.

#### 5.10 Packaging, dispatch and delivery
- Quality-approved products are prepared for packaging.
- Dispatch details are recorded.
- The order is marked as shipped when dispatched.
- Delivery progress is updated when information is available.
- Delivery is confirmed and the order is completed according to business rules.
- Customers receive relevant status updates.

#### 5.11 Payment records
- Authorized finance personnel can review payment status and transaction references.
- Payment results must be verified before an order is treated as paid.
- Failed, pending or refunded payments are recorded accurately.
- Refund actions and financial adjustments are controlled by authorized personnel and finalized business policies.

#### 5.12 Commission and payout management
- The application identifies orders associated with ambassador referrals.
- The Manufacturer Portal checks whether each order meets the commission rules.
- Authorized personnel review or approve commission records.
- Finance personnel review payout requests and record processing outcomes.
- Ambassadors can see the status of their own commission and payout records.

#### 5.13 Customer support and enquiries
- Authorized personnel review customer enquiries and order-related complaints.
- They can request missing information and communicate photograph, order or delivery issues.
- Important decisions and instructions should be recorded against the relevant order or enquiry.

#### 5.14 Reports and analytics
The Manufacturer Portal can provide permission-controlled reports such as:
- Customer and registration summaries.
- Order volume and order status.
- Sales summaries.
- Production progress and delays.
- Quality inspection and rework.
- Ambassador referrals and eligible sales.
- Commission and payout summaries.
- Payment and refund summaries.
- Customer support enquiries.

### Manufacturer Portal flowchart

```mermaid
flowchart TD
    A([Open Private Manufacturer Login]) --> B[Enter Credentials]
    B --> C{Credentials Valid and Account Authorized?}
    C -->|No| D[Reject Access]
    C -->|Yes| E[Manufacturer Dashboard]
    E --> F[View Products - Read Only]
    E --> G[Customer and Order Management]
    E --> H[Ambassador Management]
    E --> I[Production and Quality Management]
    E --> J[Dispatch and Delivery]
    E --> K[Payments, Commissions and Payouts]
    E --> L[Support, Reports and Staff Permissions]

    H --> H1[Review Ambassador Application]
    H1 --> H2{Approve?}
    H2 -->|No| H3[Reject or Request Information]
    H2 -->|Yes| H4[Activate Account and Assign Referral Identity]

    G --> G1[Receive Customer Order]
    G1 --> G2[Review Order, Payment and Photograph]
    G2 --> G3{Requirements Satisfied?}
    G3 -->|No| G4[Hold Order and Contact Customer]
    G4 --> G2
    G3 -->|Yes| G5[Accept Order and Prepare Production Job]
    G5 --> I
    I --> I1[Manufacturing]
    I1 --> I2[Quality Inspection]
    I2 --> I3{Quality Approved?}
    I3 -->|No| I4[Rework]
    I4 --> I1
    I3 -->|Yes| J
    J --> J1[Package and Dispatch]
    J1 --> J2[Update Delivery Status]
    J2 --> J3[Confirm Delivery]

    G1 --> K1[Verify Payment Record]
    H4 --> K2[Track Referral Attribution]
    J3 --> K3[Check Commission Eligibility]
    K2 --> K3
    K3 --> K4[Record Eligible Commission]
    K4 --> K5[Review Payout Request]
    K5 --> K6[Process or Reject Payout]
```

---

## 6. How the Three Portals Connect

The portals are separate experiences, but their workflows share relevant business information.

| Connection | What happens |
|---|---|
| Manufacturer → Customer | Published product information is displayed to customers. Manufacturer operations update order progress for customer tracking. |
| Manufacturer → Ambassador | The manufacturer reviews applications, activates approved accounts, assigns referral identities and manages commission and payout decisions. |
| Ambassador → Customer | The ambassador shares an assigned referral link or code. A customer can visit the public website through that referral. |
| Customer → Manufacturer | The customer submits an order, payment result and any required reference photograph for manufacturer processing. |
| Customer → Ambassador (through referral records) | When a referral is validly attributed, the related eligible order can be counted for the ambassador. |
| Manufacturer → Ambassador | Eligible commissions and payout decisions are recorded and made visible to the relevant ambassador. |

### Shared business rules

- Customers can browse the public website without logging in.
- Customer account features and order placement require customer authentication.
- Ambassador and Manufacturer login pages are separate from the public customer login.
- A private login URL does not replace authentication or authorization.
- Only approved and active ambassadors can use ambassador functions.
- Only authorized manufacturer accounts can use manufacturer functions.
- Customers can access only their own private records.
- Ambassadors can access only permitted referral and commission information related to their own activity.
- Customer photographs and sensitive payment details are not exposed to ambassadors.
- Manufacturer product access is view-only under the current agreed scope.
- Product catalogue changes are handled outside the Manufacturer Portal by the development/catalogue-management responsibility.
- Important order, payment, commission and payout changes should be recorded for accountability.

---

## 7. Complete Application Workflow

This flowchart shows the main customer journey and how it connects to the Ambassador and Manufacturer Portals. It does not use a portal-selection page: the customer arrives through the public website, while ambassadors and manufacturer personnel use their separate restricted login links.

```mermaid
flowchart TD
    START([MindFul Photography])

    START --> PUBLIC[Public Customer Website]
    START --> AMB_LINK[Separate Private Ambassador Login Link]
    START --> MFG_LINK[Separate Private Manufacturer Login Link]

    %% CUSTOMER ENTRY AND PURCHASE
    PUBLIC --> BROWSE[Browse Published Products, Photographs and Videos]
    BROWSE --> DETAILS[Search and View Product Details]
    DETAILS --> SELECT[Select Product and Options]
    SELECT --> PHOTO{Reference Photograph Required?}
    PHOTO -->|Yes| UPLOAD[Upload and Validate Photograph]
    UPLOAD --> VALID{Photograph Valid?}
    VALID -->|No| UPLOAD
    VALID -->|Yes| CART[Add to Cart]
    PHOTO -->|No| CART
    CART --> AUTH{Customer Logged In?}
    AUTH -->|No| C_LOGIN[Customer Login or Registration]
    C_LOGIN --> CHECKOUT[Checkout]
    AUTH -->|Yes| CHECKOUT
    CHECKOUT --> ADDRESS[Confirm Delivery Address and Order]
    ADDRESS --> PAYMENT[Initiate Payment]
    PAYMENT --> PAY_OK{Payment Verified?}
    PAY_OK -->|No| PAY_FAIL[Resolve or Retry Payment]
    PAY_FAIL --> PAYMENT
    PAY_OK -->|Yes| ORDER[Order Confirmed]

    %% REFERRAL ATTRIBUTION
    BROWSE -. Referral link or code, if used .-> ATTR[Record Referral Attribution]
    ATTR -. Attribution associated with eligible order .-> ORDER

    %% MANUFACTURER ACCESS AND ORDER FULFILMENT
    MFG_LINK --> M_LOGIN[Manufacturer Login]
    M_LOGIN --> M_AUTH{Credentials and Permissions Valid?}
    M_AUTH -->|No| DENY_M[Access Denied]
    M_AUTH -->|Yes| M_DASH[Manufacturer Dashboard]
    ORDER --> M_ORDER[Order Appears for Manufacturer]
    M_DASH --> M_ORDER
    M_ORDER --> REVIEW[Review Order, Payment and Photograph]
    REVIEW --> READY{Requirements Satisfied?}
    READY -->|No| HOLD[Hold Order and Contact Customer]
    HOLD --> REVIEW
    READY -->|Yes| JOB[Create and Assign Manufacturing Job]
    JOB --> PRODUCTION[Manufacturing]
    PRODUCTION --> QC[Quality Inspection]
    QC --> QC_OK{Quality Approved?}
    QC_OK -->|No| REWORK[Rework]
    REWORK --> PRODUCTION
    QC_OK -->|Yes| PACK[Packaging]
    PACK --> DISPATCH[Dispatch]
    DISPATCH --> DELIVERY[Delivery Confirmation]
    DELIVERY --> COMPLETE[Order Completed]
    COMPLETE --> CUSTOMER_TRACK[Customer Tracks Order and Can Submit Eligible Review]

    %% AMBASSADOR ACCESS AND REFERRALS
    AMB_LINK --> A_LOGIN[Ambassador Login]
    A_LOGIN --> A_AUTH{Credentials and Approved Status Valid?}
    A_AUTH -->|No| DENY_A[Access Denied]
    A_AUTH -->|Yes| A_DASH[Ambassador Dashboard]
    A_DASH --> SHARE[View and Share Assigned Referral Identity]
    SHARE --> BROWSE
    A_DASH --> REFERRALS[View Permitted Referred Customers and Orders]

    %% COMMISSIONS AND PAYOUTS
    COMPLETE --> ELIGIBILITY[Manufacturer Checks Commission Eligibility]
    ATTR --> ELIGIBILITY
    ELIGIBILITY --> ELIGIBLE{Commission Eligible?}
    ELIGIBLE -->|No| HELD[No Commission or Commission Held]
    ELIGIBLE -->|Yes| COMMISSION[Calculate and Record Commission]
    COMMISSION --> REFERRALS
    COMMISSION --> A_COMM[Ambassador Views Commission]
    A_COMM --> REQUEST[Ambassador Submits Payout Request]
    REQUEST --> M_PAYOUT[Manufacturer Reviews Payout Request]
    M_PAYOUT --> PAYOUT_DECISION{Approved?}
    PAYOUT_DECISION -->|No| PAYOUT_REJECTED[Update Rejected or Held Status]
    PAYOUT_DECISION -->|Yes| PAYOUT[Process Payout]
    PAYOUT --> A_STATUS[Ambassador Views Payout Status]

    %% CATALOGUE OWNERSHIP
    DEV[Development / Catalogue Management] --> PUBLISH[Publish or Update Product Catalogue]
    PUBLISH --> BROWSE
    M_DASH -. View-only product access .-> PUBLISH
```

---

## 8. Decisions Still to Be Finalized

The portal structure and main responsibilities are documented, but the following business rules should be confirmed before implementation:

1. Product catalogue structure, product groupings and final product information.
2. Payment methods, payment verification and refund policy.
3. Referral attribution rules, including validity duration and conflict handling.
4. Commission rate, eligible order amount and when commission becomes available.
5. Minimum payout amount, payout schedule and payout methods.
6. Order cancellation, replacement and return rules.
7. Delivery charges, delivery coverage and delivery-status update process.
8. Which manufacturer staff roles will exist and the exact permissions for each.
9. Which products require reference photographs and the upload/replacement rules.
10. Which notifications and support channels will be included in the first release.

These items should remain configurable or clearly marked as pending until the business confirms them.

---

## 9. Scope Principles

- Exactly three portals: Customer, Ambassador and Manufacturer.
- No separate Admin Portal.
- Customer website is public; Ambassador and Manufacturer login entry points are separate and restricted.
- All portals require the appropriate authentication and authorization.
- The portals share business records where required, while each user sees only information permitted for their role.
- Manufacturer product access is view-only in the current agreed scope.
- Product catalogue changes are handled by the development/catalogue-management responsibility.
- Technology choices are intentionally not specified in this document.
- Unconfirmed payment, commission, referral and delivery policies are not presented as finalized decisions.


---

## Appendix B — Original documentation inventory

This README consolidates these eight Markdown files from the `pavan` branch:

1. `README.md` — project overview, repository structure, three portals, frontend run instructions, current status, development rules.
2. `backend/README.md` — planned backend modules, security boundary, and implementation gaps.
3. `backend/src/modules/README.md` — module boundaries, ownership, modular-monolith guidance.
4. `backend/tests/README.md` — backend test categories and portal authorization coverage.
5. `docs/architecture.md` — application boundary, portal responsibilities, cross-portal workflows, security, pending decisions, current-versus-target state.
6. `frontend/AGENTS.md` — Next.js documentation and upgrade reminders (summarized in Section 14).
7. `frontend/ORIGINAL_PROJECT_README.md` — detailed original requirements (preserved in Appendix A).
8. `frontend/README.md` — frontend run instructions and demo-state warning (preserved in Section 3).

The consolidated README is intended to be the repository's single Markdown project reference. Only Markdown documentation files are removed in this cleanup; application code, assets, package files, and the `frontend/` and `backend/` directories remain.
