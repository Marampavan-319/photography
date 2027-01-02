const assert=require("node:assert/strict"),fs=require("fs"),path=require("path"),ts=require("typescript"),Module=require("module");
const file=path.resolve(__dirname,"../src/lib/private-media.ts"),m=new Module(file,module);m._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);
const {signedMediaRef,validPrivateMediaRef}=m.exports;
const origin="https://project.supabase.co",owner="12345678-1234-4234-8234-123456789abc",pathName=owner+"/image.png";
for(const bucket of ["photo-order-images","profile-avatars","photo-campus-posts"]){
 const ref={bucket,path:pathName};assert(validPrivateMediaRef(ref));assert.deepEqual(signedMediaRef(origin+"/storage/v1/object/sign/"+bucket+"/"+pathName+"?token=abc",origin),ref);
}
for(const url of ["https://other.supabase.co/storage/v1/object/sign/photo-order-images/"+pathName+"?token=abc",origin+"/storage/v1/object/public/photo-order-images/"+pathName,origin+"/storage/v1/object/sign/unknown/"+pathName+"?token=abc",origin+"/storage/v1/object/sign/photo-order-images/"+owner+"/%2E%2E%2Fprivate?token=abc","data:image/png;base64,x",origin+"/storage/v1/object/sign/photo-order-images/"+pathName])assert.equal(signedMediaRef(url,origin),null);
console.log("PASS: only known private buckets on the configured Supabase origin may refresh; unsafe paths and public or foreign URLs rejected.");
