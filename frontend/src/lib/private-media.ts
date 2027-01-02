export type PrivateMediaBucket = "photo-order-images" | "profile-avatars" | "photo-campus-posts";
export type PrivateMediaRef = {bucket:PrivateMediaBucket;path:string};
const validPath=/^[0-9a-f-]{36}\/[a-zA-Z0-9._-]{1,200}$/;
export function validPrivateMediaRef(ref:PrivateMediaRef):boolean{
  return ["photo-order-images","profile-avatars","photo-campus-posts"].includes(ref.bucket)&&validPath.test(ref.path)&&!ref.path.split("/").some(part=>part==="."||part==="..");
}
export function signedMediaRef(src:string,projectUrl:string):PrivateMediaRef|null {
  try {
    const url=new URL(src),project=new URL(projectUrl);
    if(url.origin!==project.origin||!url.searchParams.has("token"))return null;
    const match=url.pathname.match(/^\/storage\/v1\/object\/sign\/(photo-order-images|profile-avatars|photo-campus-posts)\/(.+)$/);
    if(!match)return null;
    const ref={bucket:match[1] as PrivateMediaBucket,path:decodeURIComponent(match[2])};
    return validPrivateMediaRef(ref)?ref:null;
  }catch{return null;}
}
