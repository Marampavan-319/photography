const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript"),Module=require("module"),path=require("path");
const root=path.resolve(__dirname,"../src/lib"),cache=new Map();
function load(file){if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);m.filename=file;m.paths=module.paths;cache.set(file,m);const r=m.require.bind(m);m.require=(s)=>s.startsWith("./")?load(path.resolve(path.dirname(file),s+".ts")):r(s);m._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);return m.exports;}
process.env.NEXT_PUBLIC_SUPABASE_URL="https://test.invalid";
const {catalogueImageSrc:src,CATALOGUE_IMAGE_PLACEHOLDER:placeholder,CATALOGUE_IMAGE_OPTIONS:assets,catalogueAssetPath:normalize,catalogueVariantImage:variant}=load(path.join(root,"catalogue-image-src.ts"));
assert.match(src("","mp-frames-01"),/^https:\/\/test\.invalid\/storage\/v1\/object\/public\/catalogue-images\/catalogue\/frame_/);
assert.equal(src(" ","unknown"),placeholder);assert.equal(src("",undefined),placeholder);
assert.equal(src("https://example.invalid/signed.jpg","mp-frames-01"),"https://example.invalid/signed.jpg");
assert.equal(src("/images/catalogue/frame_12x8.jpg","mp-frames-01","12 x 8"),"https://test.invalid/storage/v1/object/public/catalogue-images/catalogue/frame_12x8.jpg");
assert.equal(src("/api/catalogue-images/catalogue/frame_12x8.jpg?entity=mp-frames-01&size=12+x+8"),"https://test.invalid/storage/v1/object/public/catalogue-images/catalogue/frame_12x8.jpg");
assert.equal(normalize("/api/catalogue-images/cat_photo_frames.jpg?local=1"),undefined);
assert.equal(normalize("/images/../../bad.jpg"),undefined);
const a="/images/catalogue/album_premium.jpg",b="/images/catalogue/addon_mixing_sheets.jpg",c="/images/catalogue/album_signature.jpg";
assert.equal(variant("/api/catalogue-images/catalogue/album_premium.jpg?entity=mp-albums-01",a,b),b);
assert.equal(variant(c,a,b),c);
assert.equal(variant(undefined,a,b),undefined);
assert.ok(new Set(assets).size>=58);
assert.equal(normalize("/images/catalogue/family_memories_mini_premium.jpg"),undefined);
assert.equal(src("","mp-mini-01"),placeholder);
assert.equal(src("","mp-mini-02"),placeholder);
assert.match(src("","family-budget"),/family_mini_budget\.jpg$/);
for(const asset of assets){const url=src(asset);assert.ok(url.startsWith("https://test.invalid/storage/v1/object/public/"));assert.equal(normalize(url),asset);assert.equal(src(url),url);}
assert.equal(normalize("https://other.invalid/storage/v1/object/public/catalogue-images/catalogue/frame_12x8.jpg"),undefined);
console.log("PASS: missing public/private thumbnail uses safe catalogue alias or placeholder; legitimate URLs remain unchanged.");
