"use client";
import { useEffect,useRef,useState,type ImgHTMLAttributes,type SyntheticEvent } from "react";
import { CATALOGUE_IMAGE_PLACEHOLDER } from "@/lib/catalogue-image-src";
import { backendRecoverPrivateMedia } from "@/lib/backend-v2";
import type { PrivateMediaRef } from "@/lib/private-media";

type NativeMediaImageProps = ImgHTMLAttributes<HTMLImageElement> & { alt:string; privateMedia?:PrivateMediaRef; onUnavailable?:()=>void };
export function NativeMediaImage(props:NativeMediaImageProps) {
  return <RecoverableImage key={String(props.src??"")+":"+(props.privateMedia?.bucket??"")+":"+(props.privateMedia?.path??"")} {...props}/>;
}
function RecoverableImage({alt,src,privateMedia,onError,onUnavailable,...props}:NativeMediaImageProps){
  const initial=typeof src==="string"?src.trim():"";
  const [resolved,setResolved]=useState(initial),[attempt,setAttempt]=useState(0);
  const retries=useRef(0),pending=useRef(false),alive=useRef(false),unavailable=useRef(onUnavailable);
  useEffect(()=>{unavailable.current=onUnavailable;},[onUnavailable]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const bucket=privateMedia?.bucket,path=privateMedia?.path;
  useEffect(()=>{
    if(initial||!bucket||!path)return;
    let active=true;
    const load=async()=>{
      for(let i=0;i<2&&active;i++){
        try{const url=await backendRecoverPrivateMedia("",{bucket,path});if(active&&url){setResolved(url);return;}}catch{/* bounded retry */}
        if(i===0)await new Promise(resolve=>setTimeout(resolve,350));
      }
      if(active)unavailable.current?.();
    };void load();return()=>{active=false;};
  },[initial,bucket,path]);
  async function recover(event:SyntheticEvent<HTMLImageElement>){
    if(pending.current)return;
    const failed=resolved||initial;
    if(!failed&&!privateMedia)return;
    if(retries.current>=2){onError?.(event);unavailable.current?.();setResolved("");return;}
    pending.current=true;retries.current++;
    try{
      const url=await backendRecoverPrivateMedia(failed,privateMedia);
      if(alive.current&&url){setResolved(url);setAttempt(n=>n+1);return;}
    }catch{/* Try a fresh capability once more if the first signing request failed. */
      if(alive.current&&retries.current<2){
        retries.current++;
        try{const url=await backendRecoverPrivateMedia(failed,privateMedia);if(alive.current&&url){setResolved(url);setAttempt(n=>n+1);return;}}catch{/* Show the local fallback. */}
      }
    }finally{pending.current=false;}
    if(alive.current){onError?.(event);unavailable.current?.();setResolved("");}
  }
  // Private and local preview images remain browser-loaded. Never proxy signed tokens into the image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} key={attempt} src={resolved||CATALOGUE_IMAGE_PLACEHOLDER} alt={alt} onError={event=>{if(resolved||privateMedia)void recover(event);else onError?.(event);}}/>;
}
