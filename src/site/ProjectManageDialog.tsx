import {Choice} from "@/components/ui/select";
import {useEffect,useState,type FormEvent} from "react";
import {Dialog} from "@/components/Dialog";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {getHistory,getMembers,projectAction,getCloud} from "@/projects/client";
import type {CloudProject,Version,Collaborator} from "@/projects/contracts";
export function ProjectManageDialog({project,onClose,onChanged}:{project:CloudProject;onClose:()=>void;onChanged:()=>void}){
 const [versions,setVersions]=useState<Version[]>([]),[members,setMembers]=useState<Collaborator[]>([]),[published,setPublished]=useState(false),[url,setUrl]=useState(""),[username,setUsername]=useState(""),[role,setRole]=useState<"viewer"|"editor">("viewer"),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function refresh(){const [v,m]=await Promise.all([getHistory(project.id),getMembers(project.id)]);setVersions(v);setMembers(m.members);setPublished(m.published);}
 useEffect(()=>{void refresh().catch(e=>setError(e.message));},[project.id]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError("");try{await fn();await refresh();onChanged();}catch(e){setError(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}}
 function invite(e:FormEvent){e.preventDefault();void run(async()=>{await projectAction({action:"invite",id:project.id,username,role});setUsername("");});}
 return <Dialog title={"Sharing and history — "+project.name} size="medium" onClose={onClose}>
 <div className="grid gap-5">
 <section className="grid gap-2"><h3 className="font-semibold">Private collaborators</h3><p className="text-sm text-slate-600">Invite an existing UML Pro username. Viewers can read the current diagram; editors can update it. Only you can manage members and history.</p>
 <form onSubmit={invite} className="flex flex-wrap gap-2"><Input aria-label="Username to invite" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Username" required pattern="[A-Za-z0-9_]{3,30}" className="flex-1"/><Choice aria-label="Access" className="w-auto rounded-md border px-2" value={role} onValueChange={selected=>setRole(selected as typeof role)}><option value="viewer">Viewer</option><option value="editor">Editor</option></Choice><Button disabled={busy}>Invite</Button></form>
 {members.map(m=><div key={m.username} className="flex items-center justify-between border-b py-2"><span>{m.username} · {m.role}</span><Button variant="outline" size="sm" disabled={busy} onClick={()=>void run(async()=>{await projectAction({action:"revoke",id:project.id,username:m.username});})}>Revoke</Button></div>)}</section>
 <section className="grid gap-2"><h3 className="font-semibold">Public sharing link</h3><p className="text-sm text-slate-600">{published?"Anyone with the link can see the current diagram.":"Private — no public link is active."} Sharing is read-only and revocable.</p>
 <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>{if(confirm("Anyone with the link can read this project, including future changes. Create a new link?"))void run(async()=>{const r=await projectAction<{token:string}>({action:"publish",id:project.id});setUrl(location.origin+"/share#"+r.token);});}}>{published?"Replace link":"Create link"}</Button>{published&&<Button disabled={busy} variant="outline" onClick={()=>void run(async()=>{await projectAction({action:"unpublish",id:project.id});setUrl("");})}>Disable public link</Button>}</div>
 {url&&<div className="flex items-center gap-2"><Input readOnly value={url} aria-label="Public sharing link"/><Button variant="outline" onClick={()=>void navigator.clipboard.writeText(url).catch(()=>setError("Copy the link manually."))}>Copy</Button></div>}
 </section>
 <section className="grid gap-2"><h3 className="font-semibold">Version history</h3><p className="text-sm text-slate-600">The latest 30 saved versions. Restoring creates a new version.</p>{versions.map(v=><div key={v.revision} className="flex items-center justify-between gap-2 border-b py-2 text-sm"><span>Version {v.revision} · {new Date(v.createdAt).toLocaleString()}</span><Button size="sm" variant="outline" disabled={busy||v.revision===project.revision} onClick={()=>{if(confirm("Restore this saved version? Your current version remains in history."))void run(async()=>{const current=await getCloud(project.id);await projectAction({action:"restore",id:project.id,revision:current.revision,version:v.revision});});}}>Restore</Button></div>)}</section>
 <p role="alert" className="text-sm text-red-700 empty:hidden">{error}</p>
 </div></Dialog>;
}
