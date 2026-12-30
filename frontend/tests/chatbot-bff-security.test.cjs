"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const bffSource = fs.readFileSync(path.join(root, "src/app/api/chatbot/[...path]/route.ts"), "utf8");
const clientSource = fs.readFileSync(path.join(root, "src/lib/chatbot-api.ts"), "utf8");
const widgetSource = fs.readFileSync(path.join(root, "src/components/customer/ChatbotWidget.tsx"), "utf8");
const shellSource = fs.readFileSync(path.join(root, "src/components/shared/PortalShell.tsx"), "utf8");
const portalSessionSource = fs.readFileSync(path.join(root, "src/app/api/portal-session/route.ts"), "utf8");

const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

// 0. Least-privilege cookie path & welcome cookie lifecycle in portal-session
assert.match(portalSessionSource, /portal==="customer"\?"\/api":"\/api\/portal-session"/, "Only customer cookie may be scoped to /api");
assert.match(portalSessionSource, /mp_chat_welcome_seen_v1/, "portal-session must reset welcome cookie on login/register/logout");

// 1. BFF allowlist & security invariants
assert.match(bffSource, /isAllowedChatbotRoute/, "BFF must define route allowlist");
assert.match(bffSource, /"welcome-state"/, "BFF must allow welcome-state");
assert.match(bffSource, /"welcome-dismiss"/, "BFF must allow welcome-dismiss");
assert.match(bffSource, /"health"/, "BFF must allow health");
assert.match(bffSource, /"faqs"/, "BFF must allow faqs");
assert.match(bffSource, /"sessions"/, "BFF must allow sessions");
assert.match(bffSource, /"messages"/, "BFF must allow messages");
assert.match(bffSource, /"feedback"/, "BFF must allow feedback");
assert.match(bffSource, /X-MP-Gateway-Key/, "BFF must attach server-side gateway key");
assert.match(bffSource, /mp_secure_customer_v1/, "BFF must read HttpOnly customer session cookie");
assert.match(bffSource, /expires_at/, "BFF must reject expired customer cookies");
assert.match(bffSource, /Origin not permitted/, "BFF must enforce same-origin check");
assert.match(bffSource, /private, no-store/, "BFF must disable private response caching");
assert.match(bffSource, /httpOnly:\s*true/, "Guest cookie must be HttpOnly");
assert.match(bffSource, /sameSite:\s*"strict"/, "Guest cookie must be SameSite=Strict");
assert.match(bffSource, /UUID_PATTERN/, "BFF must validate session UUIDs");
assert.match(bffSource, /includes\("\.\."\)/, "BFF must block path traversal");
assert.match(bffSource, /includes\("%"\)/, "BFF must block encoded path bypass");
assert.match(bffSource, /AbortSignal\.timeout/, "BFF must enforce request timeouts");

// 2. Client security invariants & Task 10B contracts
assert.doesNotMatch(stripComments(clientSource), /localStorage|sessionStorage/, "Client must not use browser storage");
assert.doesNotMatch(stripComments(clientSource), /GROQ_API_KEY|PORTAL_GATEWAY_KEY|SUPABASE_SERVICE_ROLE_KEY/, "Client must never reference server secrets");
assert.match(clientSource, /\/api\/chatbot/, "Client must use same-origin /api/chatbot BFF only");
assert.match(clientSource, /isSafeChatbotNavPath/, "Client must validate navigation paths");
assert.match(clientSource, /isSafePublicImageUrl/, "Client must validate public image URLs");
assert.match(clientSource, /isSafeTrackingUrl/, "Client must validate tracking URLs");
assert.match(clientSource, /isValidUuid/, "Client must validate UUIDs");
assert.match(clientSource, /PAVAN_V2_ORDER_STAGES/, "Client must define Pavan V2 0-8 order stages");
assert.match(clientSource, /"Delivery"[\s\S]*"Delivered"/, "Pavan V2 stage 7 must be Delivery and stage 8 Delivered");
assert.match(clientSource, /preferredLanguage/, "sendMessage must support preferredLanguage");
assert.match(clientSource, /getWelcomeState/, "Client must expose getWelcomeState");
assert.match(clientSource, /dismissWelcome/, "Client must expose dismissWelcome");
assert.match(clientSource, /messageId\?:\s*string/, "Reply payload must include optional persisted messageId");

// 3. Widget security, accessibility, Task 10B UX & zero persistent storage
assert.doesNotMatch(stripComments(widgetSource), /localStorage|sessionStorage/, "Widget must not use browser storage");
assert.doesNotMatch(widgetSource, /dangerouslySetInnerHTML/, "Widget must never render raw HTML");
assert.match(widgetSource, /role="dialog"/, "Widget must use dialog semantics");
assert.match(widgetSource, /aria-label=\{t\.openAria\}/, "Launcher must have localized accessible label");
assert.match(widgetSource, /onPointerDown/, "Widget must support pointer dragging");
assert.match(widgetSource, /isInteractiveTarget/, "Header drag must ignore interactive buttons");
assert.match(widgetSource, /Escape/, "Widget must handle Escape key");
assert.match(widgetSource, /mp-session-ended/, "Widget must clear conversation on logout");
assert.match(widgetSource, /AbortController/, "Widget must cancel in-flight requests on logout/unmount");
assert.match(widgetSource, /chatbot-welcome-popup/, "Widget must render welcome popup");
assert.match(widgetSource, /QUICK_ACTION_DEFS/, "Widget must render starter quick actions");
assert.match(widgetSource, /chatbot-product-card/, "Widget must render structured product cards");
assert.match(widgetSource, /chatbot-order-card/, "Widget must render order timeline cards");
assert.match(widgetSource, /chatbot-cart-summary/, "Widget must render cart summary");
assert.match(widgetSource, /chatbot-wishlist-summary/, "Widget must render wishlist summary");
assert.match(widgetSource, /chatbot-support-preview/, "Widget must render support ticket preview");
assert.match(widgetSource, /chatbot-action-preview/, "Widget must render action preview");
assert.match(widgetSource, /chatbot-multi-intent/, "Widget must render multi-intent results");
assert.match(widgetSource, /disabled=\{!msg\.payload\.actionPreview\.executionEnabled\}/, "Action button must stay disabled when executionEnabled=false");
assert.match(widgetSource, /disabled=\{!msg\.payload\.supportTicketPreview\.executionEnabled\}/, "Support submit button must stay disabled when executionEnabled=false");
assert.match(widgetSource, /msg\.persisted === true &&[\s\S]*isValidUuid\(sessionId\) &&[\s\S]*isValidUuid\(msg\.id\)/, "Feedback must require persisted UUID message");

// 4. Customer-only mounting in PortalShell
assert.match(shellSource, /portal === "customer" && <ChatbotWidget \/>/, "ChatbotWidget must mount strictly in Customer Portal");

console.log("PASS: chatbot-bff-security.test.cjs (BFF allowlist, auth, expiry, CSRF, cookie, zero storage, Task 10B contracts, safe rendering, customer-only mount)");
