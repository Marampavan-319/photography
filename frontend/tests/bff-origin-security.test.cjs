"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTsModule(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", outputText);
  fn(mod.exports, require, mod);
  return mod.exports;
}

const originLibPath = path.resolve(__dirname, "../src/lib/bff-origin.ts");
const { isTrustedBffOrigin } = loadTsModule(originLibPath);

// 1. Both approved local development origins
assert.equal(
  isTrustedBffOrigin("http://localhost:3000", "http://localhost:3000", { NODE_ENV: "development" }),
  true,
  "dev should allow http://localhost:3000",
);
assert.equal(
  isTrustedBffOrigin("http://127.0.0.1:3000", "http://localhost:3000", { NODE_ENV: "development" }),
  true,
  "dev should allow http://127.0.0.1:3000 even when nextUrl.origin is localhost",
);
assert.equal(
  isTrustedBffOrigin("http://localhost:3000", "http://127.0.0.1:3000", { NODE_ENV: "development" }),
  true,
  "dev should allow http://localhost:3000 even when nextUrl.origin is 127.0.0.1",
);

// 2. Missing Origin header (non-browser same-origin call)
assert.equal(
  isTrustedBffOrigin(null, "http://localhost:3000", { NODE_ENV: "development" }),
  true,
  "null header (absent Origin) should be allowed",
);

// 3. Untrusted external origins
for (const bad of [
  "https://evil.example.com",
  "http://localhost:3001",
  "http://127.0.0.1:4000",
  "https://localhost:3000",
  "http://localhost.evil.com",
]) {
  assert.equal(
    isTrustedBffOrigin(bad, "http://localhost:3000", { NODE_ENV: "development" }),
    false,
    `untrusted origin must be rejected in dev: ${bad}`,
  );
}

// 4. Malformed and literal "null" origins
for (const malformed of [
  "",
  "null",
  "not-a-url",
  "http://localhost:3000/",
  "http://localhost:3000/path",
  "javascript:alert(1)",
  "file:///etc/passwd",
  " http://localhost:3000 ",
]) {
  assert.equal(
    isTrustedBffOrigin(malformed, "http://localhost:3000", { NODE_ENV: "development" }),
    false,
    `malformed origin must be rejected: ${JSON.stringify(malformed)}`,
  );
}

// 5. Spoofed Host / X-Forwarded-Host must NOT be trusted (API takes no host/forwarded header)
assert.equal(
  isTrustedBffOrigin("https://spoofed.example.com", "https://app.mindfulphoto.in", {
    NODE_ENV: "production",
    APP_ALLOWED_ORIGINS: "https://app.mindfulphoto.in",
  }),
  false,
  "spoofed origin must be rejected even if caller sets Host or X-Forwarded-Host",
);

// 6. Production strictness: localhost/127.0.0.1 NOT auto-trusted in production
assert.equal(
  isTrustedBffOrigin("http://127.0.0.1:3000", "https://app.mindfulphoto.in", {
    NODE_ENV: "production",
    APP_ALLOWED_ORIGINS: "https://app.mindfulphoto.in",
  }),
  false,
  "production must NOT auto-trust 127.0.0.1:3000",
);
assert.equal(
  isTrustedBffOrigin("http://localhost:3000", "https://app.mindfulphoto.in", {
    NODE_ENV: "production",
    APP_ALLOWED_ORIGINS: "https://app.mindfulphoto.in",
  }),
  false,
  "production must NOT auto-trust localhost:3000",
);
assert.equal(
  isTrustedBffOrigin("https://www.mindfulphoto.in", "https://app.mindfulphoto.in", {
    NODE_ENV: "production",
    APP_ALLOWED_ORIGINS: "https://app.mindfulphoto.in, https://www.mindfulphoto.in, *",
  }),
  true,
  "production should allow explicit configured origin",
);
assert.equal(
  isTrustedBffOrigin("https://wildcard.example.com", "https://app.mindfulphoto.in", {
    NODE_ENV: "production",
    APP_ALLOWED_ORIGINS: "*",
  }),
  false,
  "production must ignore wildcard *",
);

// 7. All three BFF routes must import and use isTrustedBffOrigin
for (const rel of [
  "../src/app/api/portal-session/route.ts",
  "../src/app/api/portal-session/data/route.ts",
  "../src/app/api/chatbot/[...path]/route.ts",
]) {
  const src = fs.readFileSync(path.resolve(__dirname, rel), "utf8");
  assert.match(src, /isTrustedBffOrigin/, `${rel} must use isTrustedBffOrigin`);
  assert.equal(/x-forwarded-host/i.test(src), false, `${rel} must not trust X-Forwarded-Host`);
}

console.log("PASS: bff-origin-security.test.cjs (dev origins, external/malformed/null, production strictness, all 3 routes)");
