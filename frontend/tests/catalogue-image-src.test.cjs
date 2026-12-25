const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript"),Module=require("module"),path=require("path");
const root=path.resolve(__dirname,"../src/lib"),cache=new Map();
function load(file){if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);m.filename=file;m.paths=module.paths;cache.set(file,m);const r=m.require.bind(m);m.require=(s)=>s.startsWith("./")?load(path.resolve(path.dirname(file),s+".ts")):r(s);m._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);return m.exports;}
const {catalogueImageSrc:src,CATALOGUE_IMAGE_PLACEHOLDER:placeholder}=load(path.join(root,"catalogue-image-src.ts"));
assert.match(src("","mp-frames-01"),/^\/api\/catalogue-images\/catalogue\/frame_/);
assert.equal(src(" ","unknown"),placeholder);assert.equal(src("",undefined),placeholder);
assert.equal(src("https://example.invalid/signed.jpg","mp-frames-01"),"https://example.invalid/signed.jpg");
assert.ok(src("/images/catalogue/frame_12x8.jpg","mp-frames-01","12 × 8").includes("size="));
console.log("PASS: missing public/private thumbnail uses safe catalogue alias or placeholder; legitimate URLs remain unchanged.");
