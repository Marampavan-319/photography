// Run from any directory. Default is a read-only dry run. Node 20+ and npm ci required.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),Module=require("node:module"),ts=require("typescript");
const root=__dirname, publicDir=path.join(root,"public");
const apply=process.argv.includes("--apply");
if(process.argv.slice(2).some(a=>a!=="--apply"&&a!=="--dry-run"))throw Error("Use --dry-run or --apply.");
function load(file){const filename=path.join(root,file);const m=new Module(filename,module);m.filename=filename;m.paths=module.paths;m._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,filename);return m.exports;}
const {PRODUCTS,CATEGORIES}=load("src/data/catalogue.ts"),{COMBO_COLLECTIONS}=load("src/data/combos.ts");
const categoryId=n=>"category:"+n.toLowerCase().replaceAll(" ","-");
const records=[],files=new Map(),groups=new Map();
function add(entity,src,type="gallery",primary=false,variant=null,alt=""){
 if(!src)return;if(!src.startsWith("/images/"))throw Error("Unexpected image path: "+src);
 const local=path.resolve(publicDir,src.slice(1));if(!local.startsWith(path.join(publicDir,"images")+path.sep))throw Error("Invalid path");
 const bytes=fs.readFileSync(local),hash=crypto.createHash("sha256").update(bytes).digest("hex");
 const ext=path.extname(local).toLowerCase(),mime={".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".webp":"image/webp",".avif":"image/avif"}[ext];
 if(!mime||bytes.length>10485760)throw Error("Unsupported image: "+src);
 const bucket=entity.startsWith("site:")?"website-media":"catalogue-images";
 const storagePath=src.slice(8).replace(/\.[^.]+$/,"")+"-"+hash.slice(0,16)+ext;
 const key=bucket+"/"+storagePath;files.set(key,{bucket,storagePath,bytes,mime,src});
 const group=entity+"|"+(variant||"");
 if(!groups.has(group))groups.set(group,new Set());const seen=groups.get(group);
 if(seen.has(key))return;
 const order=seen.size;seen.add(key);
 records.push({entity_id:entity,variant_sku:variant,bucket_name:bucket,storage_path:storagePath,image_type:type,alt_text:alt,is_primary:primary,display_order:order,is_active:true});
}
function sku(id,options){const e=Object.entries(options).filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b));return e.length?"product-"+id+"-"+e.map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&"):id;}
for(const c of CATEGORIES)add(categoryId(c.name),c.img,"thumbnail",true,null,c.name);
for(const p of PRODUCTS){
 add(p.id,p.img,"thumbnail",true,null,p.name);
 for(const image of p.gallery||[])add(p.id,image,"gallery",false,null,p.name);
 let variants=[{}];for(const g of p.optionGroups)variants=variants.flatMap(o=>g.choices.map(v=>({...o,[g.label]:v})));
 for(const opts of variants){const size=(p.sizeOptions||[]).find(v=>v.label===opts.Size);if(size?.img)add(p.id,size.img,"thumbnail",true,sku(p.id,opts),p.name+" "+size.label);}
}
for(const c of COMBO_COLLECTIONS){
 add("collection:"+c.slug,c.coverImg,"thumbnail",true,null,c.name);
 for(const o of c.options){add(o.id,o.img,"thumbnail",true,null,c.name+" "+o.comboTitle);
 if(o.upgradeOption)add(o.id,o.img,"thumbnail",true,"combo-"+c.slug+"-"+o.id+"-upgrade",c.name+" "+o.comboTitle+" (upgraded)");}
}
const mapped=new Set([...files.values()].map(f=>f.src));
const extra={
 "catalogue/addon_calendar_6p.jpg":"mp-albums-01",
 "catalogue/addon_mixing_sheets.jpg":"mp-albums-01",
 "catalogue/family_hero.jpg":"collection:family-collection",
 "catalogue/teacher_hero.jpg":"collection:teachers-memories",
 "catalogue/timeless_hero.jpg":"collection:timeless-memories",
 "catalogue/journey_book.jpg":"mp-journal-01",
 "hero_studio.jpg":"site:hero"
};
for(const [rel,entity] of Object.entries(extra))if(!mapped.has("/images/"+rel))add(entity,"/images/"+rel,entity.startsWith("site:")?"hero":"gallery",false,null,rel);
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const unmapped=walk(path.join(publicDir,"images")).filter(p=>/\.(jpe?g|png|webp|avif)$/i.test(p)).map(p=>"/"+path.relative(publicDir,p).split(path.sep).join("/")).filter(src=>![...files.values()].some(f=>f.src===src));
// Preserve unclassified public assets in a separate site gallery, not under a guessed product.
for(const src of unmapped)add("site:banners",src,"banner",false,null,path.basename(src));
console.log(JSON.stringify({mode:apply?"apply":"dry-run",uniqueSourceFiles:new Set([...files.values()].map(f=>f.src)).size,storageObjects:files.size,imageRows:records.length,unclassifiedAssets:unmapped,records},null,2));
if(!apply)process.exit(0);
const url=process.env.SUPABASE_URL,token=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(url?.replace(/\/$/,"")!=="https://mgdvudcaqrdccatienmn.supabase.co"||!token)throw Error("Set SUPABASE_URL to the Ganesh project and SUPABASE_SERVICE_ROLE_KEY in this terminal.");
const base=url.replace(/\/$/,"");
const headers={apikey:token,Authorization:"Bearer "+token};
async function req(route,init={}){const response=await fetch(base+route,{...init,headers:{...headers,...init.headers}});if(!response.ok)throw Error("Request failed: "+response.status+" "+route+" "+(await response.text()).slice(0,300));return response;}
const enc=s=>s.split("/").map(encodeURIComponent).join("/");
(async()=>{
 const parents=await (await req("/rest/v1/photo_catalogue_entities?select=id")).json();
 const variants=await (await req("/rest/v1/photo_v2_inventory?select=sku,product_id")).json();
 const ids=new Set(parents.map(r=>r.id)),variantMap=new Map(variants.map(r=>[r.sku,r.product_id]));
 for(const r of records){if(!ids.has(r.entity_id)||r.variant_sku&&variantMap.get(r.variant_sku)!==r.entity_id)throw Error("Invalid association: "+JSON.stringify(r));}
 const existing=await (await req("/rest/v1/photo_images?select=id,entity_id,variant_sku,bucket_name,storage_path,is_primary,is_active")).json();
 const identity=r=>JSON.stringify([r.entity_id,r.variant_sku,r.bucket_name,r.storage_path]);
 const known=new Set(existing.map(identity));
 const primary=new Set(existing.filter(r=>r.is_active&&r.is_primary).map(r=>JSON.stringify([r.entity_id,r.variant_sku])));
 for(const r of records){if(!known.has(identity(r))&&r.is_primary&&primary.has(JSON.stringify([r.entity_id,r.variant_sku])))throw Error("Existing primary image differs; review manually: "+r.entity_id);}
 for(const f of files.values()){
  const route="/storage/v1/object/"+f.bucket+"/"+enc(f.storagePath);
  const response=await fetch(base+route,{method:"POST",headers:{...headers,"Content-Type":f.mime,"x-upsert":"false"},body:f.bytes});
  if(!response.ok){const body=await response.text();if(!/already exists|duplicate/i.test(body))throw Error("Upload failed: "+response.status+" "+f.src);}
  const verify=await req("/storage/v1/object/authenticated/"+f.bucket+"/"+enc(f.storagePath));
  const digest=crypto.createHash("sha256").update(Buffer.from(await verify.arrayBuffer())).digest("hex");
  if(digest!==crypto.createHash("sha256").update(f.bytes).digest("hex"))throw Error("Checksum mismatch: "+f.src);
 }
 const missing=records.filter(r=>!known.has(identity(r)));
 if(missing.length)await req("/rest/v1/photo_images?on_conflict=entity_id,variant_sku,bucket_name,storage_path",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(missing)});
 const after=await (await req("/rest/v1/photo_images?select=entity_id,variant_sku,bucket_name,storage_path")).json();
 const verified=new Set(after.map(identity));if(records.some(r=>!verified.has(identity(r))))throw Error("Metadata verification failed.");
 console.log("SUCCESS: verified "+files.size+" storage objects and "+records.length+" image associations; no source files deleted.");
})().catch(e=>{console.error(e.message);process.exitCode=1;});
