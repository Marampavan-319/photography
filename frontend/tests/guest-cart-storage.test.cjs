const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const Module = require("node:module");
const previous = Module._extensions[".ts"];
const resolve = Module._resolveFilename;
Module._extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
Module._resolveFilename = function(request, parent, ...args) {
  if (request.startsWith("@/")) request = path.join(__dirname, "../src", request.slice(2));
  return resolve.call(this, request, parent, ...args);
};
try {
  const { serializeGuestCart, restoreGuestCart, mergeGuestCheckoutCart } = require("../src/lib/guest-cart-storage.ts");
  const { CATEGORIES, PRODUCTS, getProductById, resolveProductPrice } = require("../src/data/catalogue.ts");
  const { COMBO_COLLECTIONS } = require("../src/data/combos.ts");
  const { applyInventoryPricing, currentCartPrice, repriceCart, resolveProductSubmissionRule, resolveComboSubmissionRequirements } = require("../src/lib/catalogue-pricing.ts");
  assert.equal(CATEGORIES.length, 5);
  assert.equal(PRODUCTS.length, 5);
  assert.equal(getProductById("mp-mini-01"), undefined);
  assert.equal(getProductById("mp-mini-02"), undefined);
  assert.equal(restoreGuestCart([{cartItemId:"removed",productId:"mp-mini-01",qty:1,options:{Size:"Budget Combo"}}]).length,0);
  assert.equal(COMBO_COLLECTIONS.length,10);
  const frame = getProductById("mp-frames-01");
  const size = frame.sizeOptions[0].label;
  const family = COMBO_COLLECTIONS.find(c => c.options.some(o => !!o.upgradeOption));
  const option = family.options.find(o => !!o.upgradeOption);
  assert.ok(Number.isNaN(resolveProductPrice(frame,size).price));
  const frameRow = {sku:"frame-test",product_id:frame.id,active:true,stock:10,price:1234,details:{options:{Size:size},submissionRequirements:[{id:"product",method:"drive",min:0,max:0}]}};
  const comboRow = {sku:"combo-"+family.slug+"-"+option.id,product_id:option.id,active:true,stock:10,price:2345,details:{submissionRequirements:[{id:"test-group",method:"upload",min:2,max:3}]}};
  const upgradeRow = {...comboRow,sku:comboRow.sku+"-upgrade",price:2678};
  applyInventoryPricing([frameRow,comboRow,upgradeRow]);
  assert.equal(resolveProductSubmissionRule(frame,{Size:size}).method,"drive");
  const dbRules=resolveComboSubmissionRequirements(family,option);assert.equal(dbRules[0].id,"test-group");assert.equal(dbRules[0].minRequiredCount,2);assert.equal(dbRules[0].requiredCount,3);
  const item = {
    cartItemId: "guest-frame", productId: frame.id, name: frame.name,
    category: frame.category, price: 1, qty: 2, img: frame.img,
    options: { Size: size, Private: "personal secret" }, meta: "Monogram private",
    monogram: "private", uploadedPhoto: { dataUrl: "data:image/png;base64,PRIVATE" },
    googleDriveLink: "https://drive.google.com/private-test",
  };
  const stored = serializeGuestCart([item]);
  assert.deepEqual(Object.keys(stored[0]).sort(), ["cartItemId","options","productId","qty"].sort());
  assert.equal(stored[0].options.Private, undefined);
  assert.equal(stored[0].qty, 2);
  const restored = restoreGuestCart(stored)[0];
  assert.equal(restored.price, resolveProductPrice(frame, size).price);
  assert.notEqual(restored.price, item.price);
  assert.equal(restored.uploadedPhoto, undefined);
  assert.equal(restored.googleDriveLink, undefined);
  assert.equal(restored.monogram, undefined);
  assert.equal(restoreGuestCart([item])[0].price, restored.price);
  assert.ok(option);
  const combo = { cartItemId: "guest-combo", productId: option.id, isCombo: true, comboSlug: family.slug,
    comboOptionId: option.id, qty: 1, options: { Upgrade: option.upgradeOption.label }, price: 1 };
  const saved = { ...item, cartItemId:"saved-frame",qty:1,googleDriveLink:"https://drive.google.com/saved" };
  const fullGuest = [item,combo];
  const migrated = mergeGuestCheckoutCart([saved],fullGuest);
  assert.deepEqual(migrated,[saved,item,combo]);
  assert.equal(migrated[1].uploadedPhoto.dataUrl,item.uploadedPhoto.dataUrl);
  assert.equal(migrated[1].googleDriveLink,item.googleDriveLink);
  assert.equal(migrated[1].qty,2);
  assert.deepEqual(mergeGuestCheckoutCart(migrated,fullGuest),migrated);
  assert.deepEqual(mergeGuestCheckoutCart([saved],[item,item,combo]),migrated);
  assert.deepEqual(mergeGuestCheckoutCart([saved],[{...saved,qty:9}]),[saved]);
  console.log("PASS: checkout sign-in merges all guest cart lines without duplicates or overwriting saved items.");
  const serialized = serializeGuestCart([combo]);
  assert.equal("price" in serialized[0], false);
  assert.equal(serialized[0].upgrade, true);
  assert.deepEqual(serialized[0].options, {});
  assert.equal(JSON.stringify(serialized).includes(option.upgradeOption.label), false);
  assert.equal(restoreGuestCart(serialized)[0].price, option.price + option.upgradeOption.extraPrice);
  assert.equal(restoreGuestCart([{ ...item, qty: -1 }, { ...item, productId: "missing" }, null]).length, 0);
  assert.equal(currentCartPrice(restored),1234);
  applyInventoryPricing([{...frameRow,price:4321},comboRow,{...upgradeRow,price:3000}]);
  assert.equal(repriceCart([restored])[0].price,4321);
  assert.equal(restoreGuestCart(serialized)[0].price,3000);
  applyInventoryPricing([]);
  assert.ok(Number.isNaN(restoreGuestCart(stored)[0].price));
  assert.deepEqual(serializeGuestCart(restoreGuestCart(stored)),stored);
  console.log("PASS: guest cart stores selection IDs only; standalone/upgrade prices are recalculated and tampered data discarded.");
} finally {
  Module._extensions[".ts"] = previous;
  Module._resolveFilename = resolve;
}
