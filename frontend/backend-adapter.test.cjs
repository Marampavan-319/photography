const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.resolve(__dirname, 'src/lib/backend-v2.ts'), 'utf8');

const removedLegacyFunctions = [
  'restoreBackend',
  'backendSignIn',
  'backendRegister',
  'uploadBackendPhoto',
  'backendCheckout',
  'backendLoadCart',
  'backendSaveCart',
  'backendCreateSupport',
  'photoURL',
];

for (const fn of removedLegacyFunctions) {
  assert.equal(
    new RegExp(`function\\s+${fn}\\b`).test(src),
    false,
    `Legacy direct-Supabase function ${fn} must remain removed from backend-v2.ts`
  );
}

assert.equal(
  src.includes('/admin/orders/'),
  true,
  'Admin order and photo-signing paths must route through Express /api/v1/admin/orders/*'
);
assert.equal(
  src.includes('/manufacturer/orders/'),
  true,
  'Manufacturer order and photo-signing paths must route through Express /api/v1/manufacturer/orders/*'
);
assert.equal(
  src.includes('/photos/signed-urls'),
  true,
  'Staff order photo signing must use Express /photos/signed-urls endpoints'
);
assert.equal(
  src.includes('/storage/v1/object/sign/'),
  false,
  'Direct Supabase Storage signing must not remain in backend-v2.ts'
);

console.log('PASS: backend-v2.ts Express-only contract verified (9 legacy direct-Supabase helpers removed).');
