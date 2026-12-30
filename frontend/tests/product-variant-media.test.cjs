const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript"), Module = require("node:module");
const root = path.resolve(__dirname, "../src"), cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module); m.filename = file; m.paths = module.paths; cache.set(file, m);
  const original = m.require.bind(m);
  m.require = id => id.startsWith("@/") ? load(path.join(root, id.slice(2) + ".ts")) :
    id.startsWith("./") ? load(path.resolve(path.dirname(file), id + ".ts")) : original(id);
  m._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, file);
  return m.exports;
}
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
const {productVariantMedia, comboVariantMedia, selectedProductMediaIndex, stepProductMedia} = load(path.join(root, "lib/product-variant-media.ts"));
const {getProductById}=load(path.join(root,"data/catalogue.ts"));
for(const [id,variants] of [["mp-frames-01",[["12 \u00d7 8","frame_12x8.jpg"],["12 \u00d7 18","frame_12x18.jpg"]]],["mp-calendars-01",[["3 Pages","calendar_3p.jpg"],["6 Pages","calendar_6p.jpg"]]]]) {
  const p=getProductById(id);
  for(const [size,filename] of variants) {
    assert.equal(productVariantMedia(p,"not-loaded",size,[])[0].src.split("/").at(-1),filename);
    const withoutImages={...p,sizeOptions:p.sizeOptions.map(option=>({...option,img:undefined}))};
    const sku="product-"+id+"-Size="+encodeURIComponent(size);
    assert.equal(productVariantMedia(withoutImages,sku,size,[])[0].src.split("/").at(-1),filename);
  }
}
const product = { id: "album", name: "Album", sizeOptions: [{label:"A3", img:"/images/catalogue/album_premium.jpg"}, {label:"A4", img:"/images/catalogue/album_hardcover.jpg"}], gallery:["/images/catalogue/album_signature.jpg"] };
const row = (id, sku, name, order, extra={}) => ({id,entity_id:"album",variant_sku:sku,bucket_name:"catalogue-images",storage_path:name,image_type:"gallery",alt_text:name,is_primary:false,is_active:true,display_order:order,...extra});
const records = [
  row("6","A3","demo-2.mp4",8,{bucket_name:"catalogue-videos",image_type:"video"}),
  row("2","A3","a3-closeup.jpg",1),
  row("1","A3","a3-primary.jpg",99,{image_type:"thumbnail",is_primary:true}),
  row("3","A3","a3-side.jpg",1),
  row("5","A3","demo.mp4",4,{bucket_name:"catalogue-videos",image_type:"video"}),
  row("4","A4","a4-primary.jpg",0,{image_type:"thumbnail",is_primary:true}),
  row("7","A3","a3-side.jpg",2),
  row("8","A3","inactive.jpg",3,{is_active:false}),
  row("9","A3","../bad.jpg",3),
  row("10",null,"shared.jpg",0),
  row("11","A3","wrong-product.jpg",0,{entity_id:"other"}),
  row("12","A3","private.jpg",0,{bucket_name:"photo-order-images"}),
  row("13","A3","hero.jpg",0,{image_type:"hero"})
];
const gallery = productVariantMedia(product,"A3","A3",records);
assert.deepEqual(gallery.map(x=>x.src.split("/").at(-1)),["a3-primary.jpg","a3-closeup.jpg","a3-side.jpg","demo.mp4","demo-2.mp4"]);
assert.deepEqual(gallery.map(x=>x.kind),["image","image","image","video","video"]);
assert.equal(productVariantMedia(product,"A4","A4",records).length,1);
assert.match(productVariantMedia(product,"A4","A4",records)[0].src,/a4-primary.jpg$/);
assert.match(productVariantMedia(product,"missing","A4",records)[0].src,/album_hardcover.jpg$/);
const selected = gallery[2].src;
const reordered = productVariantMedia(product,"A3","A3",records.concat(row("0","A3","new.jpg",0)));
assert.equal(reordered[selectedProductMediaIndex(reordered,selected)].src,selected);
assert.equal(stepProductMedia(gallery,gallery.at(-1).src,1),gallery[0].src);
assert.equal(stepProductMedia(gallery,gallery[0].src,-1),gallery.at(-1).src);
assert.equal(selectedProductMediaIndex(gallery,"removed"),0);
console.log("PASS: multi-image/video variant isolation, active rows, stable ordering and selection, safe paths, deduplication and wraparound.");
const combo = {id:"family-budget", comboTitle:"Family Mini", tierLabel:"Budget", img:"/images/catalogue/family_mini_budget.jpg"};
const comboRow = (id, sku, name, order, extra={}) => row(id,sku,name,order,{entity_id:combo.id,...extra});
const comboRows = [
  comboRow("a","base","base.jpg",0,{is_primary:true}),
  comboRow("b","base","detail.jpg",1),
  comboRow("c","base","preview.mp4",100,{image_type:"video",bucket_name:"catalogue-videos"}),
  comboRow("d","upgrade","upgrade.jpg",0,{is_primary:true}),
  comboRow("e",null,"collection.jpg",0),
  comboRow("f","base","wrong-option.jpg",0,{entity_id:"family-premium"})
];
const comboBase = comboVariantMedia(combo,"base",comboRows);
assert.deepEqual(comboBase.map(x=>x.src.split("/").at(-1)),["base.jpg","detail.jpg","preview.mp4"]);
assert.deepEqual(comboVariantMedia(combo,"upgrade",comboRows).map(x=>x.src.split("/").at(-1)),["upgrade.jpg"]);
assert.match(comboVariantMedia(combo,"missing",comboRows)[0].src,/family_mini_budget.jpg$/);
const selectedComboMedia=comboBase[1].src;
const extendedCombo=comboVariantMedia(combo,"base",comboRows.concat(comboRow("a2","base","new.jpg",0)));
assert.equal(extendedCombo[selectedProductMediaIndex(extendedCombo,selectedComboMedia)].src,selectedComboMedia);
console.log("PASS: combo edition and upgrade isolation, multiple images/videos and stable selection.");
