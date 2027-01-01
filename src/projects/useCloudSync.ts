import {useEffect,useRef,useState} from "react";
import {getCloud,projectAction,ProjectError} from "./client";
import type {ProjectDocument} from "./contracts";
import type {Saved} from "../lib/saved";
export type SyncStatus="saving"|"saved"|"error"|"conflict"|"full";
export function useCloudSync(cloud:ProjectDocument|undefined,now:Saved,apply:(data:Saved)=>void,draftKey:string){
 const [listed,setListed]=useState(!!cloud?.listed);
 const [status,setStatus]=useState<SyncStatus>("saved");
 const revision=useRef(cloud?.revision??0),saved=useRef(JSON.stringify(cloud?.snapshot??now)),latest=useRef(now),applying=useRef(apply),blocked=useRef(false),active=useRef(true),inFlight=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 latest.current=now;applying.current=apply;
 const dirty=()=>JSON.stringify(latest.current)!==saved.current;
 const draft=()=>{try{localStorage.setItem(draftKey,JSON.stringify({revision:revision.current,snapshot:latest.current}));}catch{}};
 const clear=()=>{try{localStorage.removeItem(draftKey);}catch{}};
 async function flush(){
  if(!cloud||!active.current||blocked.current||inFlight.current||!dirty())return;
  inFlight.current=true;setStatus("saving");
  const snapshot=latest.current;const serialized=JSON.stringify(snapshot);
  try{
   const result=await projectAction({action:"save",id:cloud.id,revision:revision.current,snapshot});
   if(!active.current)return;
   revision.current=result.revision;saved.current=serialized;
   if(!dirty()){clear();setStatus("saved");}else {draft();setStatus("saving");}
  }catch(e){
   if(active.current){blocked.current=true;draft();setStatus(e instanceof ProjectError&&e.status===409?"conflict":e instanceof ProjectError&&e.status===422?"full":"error");}
  }finally{
   inFlight.current=false;
   if(active.current&&!blocked.current&&dirty())timer.current=setTimeout(()=>void flush(),500);
  }
 }
 useEffect(()=>{
  active.current=true;
  if(!cloud)return;
  let polling=false;
  const poll=setInterval(async()=>{
   if(polling||inFlight.current||dirty()||blocked.current||document.visibilityState==="hidden")return;
   polling=true;
   try{
    const doc=await getCloud(cloud.id);
    if(active.current&&!dirty()&&!inFlight.current&&doc.revision>revision.current){setListed(!!doc.listed);revision.current=doc.revision;saved.current=JSON.stringify(doc.snapshot);applying.current(doc.snapshot);setStatus("saved");}
    if(doc.role==="viewer"&&active.current){blocked.current=true;setStatus("error");}
   }catch(e){if(active.current&&e instanceof ProjectError&&[401,403,404].includes(e.status)){blocked.current=true;setStatus("error");}}
   finally{polling=false;}
  },4000);
  const leaving=(e:BeforeUnloadEvent)=>{if(dirty()){draft();e.preventDefault();e.returnValue="";}};
  window.addEventListener("beforeunload",leaving);
  return()=>{active.current=false;clearInterval(poll);clearTimeout(timer.current);window.removeEventListener("beforeunload",leaving);if(dirty())draft();};
 },[cloud?.id]);
 useEffect(()=>{
  if(!cloud)return;
  // Undo or reapply can return to the saved snapshot before the debounce fires.
  if(!dirty()){
   if(!inFlight.current&&!blocked.current){clear();setStatus("saved");}
   return;
  }
  draft();if(blocked.current)return;
  setStatus("saving");clearTimeout(timer.current);timer.current=setTimeout(()=>void flush(),700);
  return()=>clearTimeout(timer.current);
 },[cloud?.id,now]);
 const retry=()=>{blocked.current=false;void flush();};
 return {status,retry,listed};
}
