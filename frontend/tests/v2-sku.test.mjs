import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KNOWN_V2_INVENTORY_SKUS,
  buildV2CheckoutLines,
  extractCartItemPhotoPaths,
  resolveV2InventorySku,
  selectCheckoutRoute,
} from '../src/lib/v2Sku.ts';

const VALID_PHOTO = '11111111-1111-4111-8111-111111111111/photo-1.jpg';
const VALID_PHOTO_2 = '11111111-1111-4111-8111-111111111111/photo-2.jpg';

const COMBO_PREFIXES = [
  'dads-little-princess',
  'department-chronicles',
  'family-collection',
  'friends-forever',
  'memory-starter',
  'moms-little-prince',
  'my-gang',
  'signature-collection',
  'teachers-memories',
  'timeless-memories',
];

function skuToCartItem(sku) {
  if (sku.startsWith('combo-')) {
    const rest = sku.slice('combo-'.length);
    const matchedSlug = COMBO_PREFIXES.find((slug) => rest.startsWith(`${slug}-`));
    assert.ok(matchedSlug, `Unknown combo slug prefix for SKU: ${sku}`);
    const afterSlug = rest.slice(matchedSlug.length + 1);
    const isUpgrade = afterSlug.endsWith('-upgrade');
    const productId = isUpgrade ? afterSlug.slice(0, -'-upgrade'.length) : afterSlug;
    return {
      productId,
      isCombo: true,
      comboSlug: matchedSlug,
      options: isUpgrade ? { Upgrade: 'Yes' } : {},
    };
  }

  assert.ok(sku.startsWith('product-'), `Unexpected SKU prefix: ${sku}`);
  const match = sku.match(/^product-([a-z0-9-]+?)-(Photo%20Capacity=.+|Size=.+)$/);
  assert.ok(match, `Unable to parse product SKU: ${sku}`);
  const productId = match[1];
  const query = match[2];
  const options = {};
  for (const pair of query.split('&')) {
    const [rawKey, rawVal] = pair.split('=');
    options[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
  }
  return { productId, isCombo: false, options };
}

test('all 62 exact live photo_v2_inventory SKUs resolve deterministically', () => {
  assert.equal(KNOWN_V2_INVENTORY_SKUS.size, 62);
  for (const sku of KNOWN_V2_INVENTORY_SKUS) {
    const cartItem = skuToCartItem(sku);
    const resolved = resolveV2InventorySku(cartItem);
    assert.equal(resolved, sku, `Round-trip SKU mismatch for ${sku}`);
  }
});

test('unknown or unsupported SKUs return null without guessing', () => {
  assert.equal(resolveV2InventorySku({ productId: 'mp-albums-01', options: {} }), null);
  assert.equal(
    resolveV2InventorySku({ productId: 'mp-frames-01', options: { Size: '99 × 99' } }),
    null
  );
  assert.equal(
    resolveV2InventorySku({ productId: 'dept-c1', isCombo: true, options: {} }),
    null
  );
  assert.equal(
    resolveV2InventorySku({
      productId: 'unknown-combo',
      isCombo: true,
      comboSlug: 'department-chronicles',
      options: {},
    }),
    null
  );
});

test('extractCartItemPhotoPaths deduplicates single and multi-photo Storage paths', () => {
  const paths = extractCartItemPhotoPaths({
    uploadedPhoto: { storagePath: VALID_PHOTO },
    uploadedPhotos: [
      {
        photos: [
          { storagePath: VALID_PHOTO },
          { storagePath: VALID_PHOTO_2 },
          { backendPath: VALID_PHOTO_2 },
        ],
      },
    ],
  });
  assert.deepEqual(paths, [VALID_PHOTO, VALID_PHOTO_2]);
});

test('buildV2CheckoutLines converts payload fields matching Express v2 Zod schema', () => {
  const lines = buildV2CheckoutLines([
    {
      productId: 'mp-albums-01',
      qty: 2,
      options: {
        Size: 'A3',
        'Photo Capacity': '100 Photos',
        Monogram: 'A'.repeat(200),
      },
      uploadedPhoto: { storagePath: VALID_PHOTO },
    },
    {
      productId: 'dept-c1',
      isCombo: true,
      comboSlug: 'department-chronicles',
      qty: 1,
      options: { Upgrade: 'Yes' },
      googleDriveLink: 'https://drive.google.com/drive/folders/abc123',
    },
  ]);

  assert.equal(lines?.length, 2);
  assert.deepEqual(lines?.[0], {
    sku: 'product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=A3',
    qty: 2,
    photos: [VALID_PHOTO],
    monogram: 'A'.repeat(150),
  });
  assert.deepEqual(lines?.[1], {
    sku: 'combo-department-chronicles-dept-c1-upgrade',
    qty: 1,
    photos: [],
    googleDriveLink: 'https://drive.google.com/drive/folders/abc123',
  });
});

test('buildV2CheckoutLines rejects missing photo/drive, invalid drive URL, and >20 items', () => {
  assert.equal(
    buildV2CheckoutLines([
      {
        productId: 'mp-frames-01',
        qty: 1,
        options: { Size: '12 × 8' },
        googleDriveLink: 'https://evil.example/photos',
      },
    ]),
    null
  );

  const tooMany = Array.from({ length: 21 }, () => ({
    productId: 'mp-frames-01',
    qty: 1,
    options: { Size: '12 × 8' },
    uploadedPhoto: { storagePath: VALID_PHOTO },
  }));
  assert.equal(buildV2CheckoutLines(tooMany), null);
});

test('selectCheckoutRoute keeps referred orders on v1 and routes eligible non-referred orders to v2', () => {
  assert.equal(selectCheckoutRoute({ hasReferralCode: true, canBuildV2Lines: true }), 'v1');
  assert.equal(selectCheckoutRoute({ hasReferralCode: true, canBuildV2Lines: false }), 'v1');
  assert.equal(selectCheckoutRoute({ hasReferralCode: false, canBuildV2Lines: true }), 'v2');
  assert.equal(selectCheckoutRoute({ hasReferralCode: false, canBuildV2Lines: false }), 'v1');
});
