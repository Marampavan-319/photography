const fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module');
const root=path.resolve(__dirname,'..');
function load(p){const filename=path.resolve(root,p);const src=fs.readFileSync(filename,'utf8');const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const m=new Module(filename,module);m.filename=filename;m.paths=module.paths;m._compile(out,filename);return m.exports;}
const {PRODUCTS,resolveProductPrice}=load('src/data/catalogue.ts');
const {COMBO_COLLECTIONS}=load('src/data/combos.ts');
const rows=[];
function variantKey(id,options){const entries=Object.entries(options).filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b));return entries.length?'product-'+id+'-'+entries.map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&'):id;}
for(const p of PRODUCTS){let combos=[{}];for(const g of p.optionGroups) combos=combos.flatMap(c=>g.choices.map(v=>({...c,[g.label]:v})));for(const o of combos){const price=resolveProductPrice(p,o.Size,o['Photo Capacity']);if(price.priceOnRequest)continue;rows.push([variantKey(p.id,o),p.id,{name:p.name,img:p.img,category:p.category,options:o,meta:Object.values(o).join(' | ')},price.price]);}}
for(const c of COMBO_COLLECTIONS)for(const o of c.options){if(o.priceOnRequest)continue;for(const upgrade of [false,...(o.upgradeOption?[true]:[])]){const sku='combo-'+c.slug+'-'+o.id+(upgrade?'-upgrade':'');rows.push([sku,o.id,{name:o.comboTitle,img:o.img,category:'Combo Collection',meta:o.tierLabel,options:{Combo:o.tierLabel,Edition:o.comboTitle,...(upgrade?{Upgrade:o.upgradeOption.label}:{})},isCombo:true,comboSlug:c.slug,comboOptionId:o.id},o.price+(upgrade?o.upgradeOption.extraPrice:0)]);}}
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
const sql="-- Derived from current UI source. Inactive stock 0; approval required to activate.\ninsert into public.photo_v2_inventory(sku,product_id,details,price,stock,active) values\n"+rows.map(([s,id,d,p])=>'('+[q(s),q(id),q(JSON.stringify(d))+'::jsonb',p,0,false].join(',')+')').join(',\n')+"\non conflict(sku) do nothing;\n";
fs.writeFileSync(path.resolve(root,'../supabase/staged/v2_catalogue_seed.sql'),sql);console.log('Generated '+rows.length+' variants, all inactive/zero stock.');
