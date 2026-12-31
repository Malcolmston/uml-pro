import {blankSnapshot,type CloudProject,type ProjectDocument,type ProjectCommand,type Version,type Collaborator} from "./contracts";
import type {Saved} from "../lib/saved";
export class ProjectError extends Error {constructor(message:string,public readonly status:number){super(message)}}
async function json<T>(res:Response):Promise<T>{
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new ProjectError(typeof data.error==="string"?data.error:"Project request failed.",res.status);
 return data as T;
}
export const listCloud=()=>fetch("/api/projects",{cache:"no-store"}).then(json<{projects:CloudProject[]}>).then(r=>r.projects);
export const getCloud=(id:string)=>fetch("/api/projects?id="+encodeURIComponent(id),{cache:"no-store"}).then(json<ProjectDocument>);
export const getHistory=(id:string)=>fetch("/api/projects?history&id="+encodeURIComponent(id),{cache:"no-store"}).then(json<{versions:Version[]}>).then(r=>r.versions);
export const getMembers=(id:string)=>fetch("/api/projects?members&id="+encodeURIComponent(id),{cache:"no-store"}).then(json<{members:Collaborator[];published:boolean}>);
export function projectAction<T=ProjectDocument>(command:ProjectCommand):Promise<T>{
 return fetch("/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(command)}).then(json<T>);
}
export const createCloud=(name:string,description:string,snapshot:Saved=blankSnapshot,clientId:string=crypto.randomUUID())=>projectAction({action:"create",name,description,snapshot,clientId});
