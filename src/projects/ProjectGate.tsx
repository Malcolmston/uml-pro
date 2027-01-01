import { fingerprint } from "../assistant/history";
import {useEffect,useState} from "react";
import {App} from "../App";
import {DiagramPicture} from "../components/DiagramPicture";
import {useAccountId} from "../accounts/RequireSession";
import {keyOf,listProjects,openProject} from "../lib/projects";
import {createCloud,getCloud} from "./client";
import {blankSnapshot,snapshotSchema,type ProjectDocument} from "./contracts";
export function ProjectGate(){
 const id=new URLSearchParams(location.search).get("project");
 const user=useAccountId()!;
 const [doc,setDoc]=useState<ProjectDocument>(),[error,setError]=useState(""),[draft,setDraft]=useState<unknown>(),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;
  if(!id){location.replace("/dashboard");return;}
  const old=listProjects(user).find(p=>p.id===id);
  const open=old?createCloud(old.name.slice(0,80),old.description.slice(0,200),openProject(user,id)??blankSnapshot,id).then(p=>{if(active)history.replaceState(null,"","/editor?project="+p.id);return p;}):getCloud(id);
  open.then(async p=>{
    if(!active)return;
    const key=keyOf(user,p.id)+":draft";
    let prior;
    try{prior=JSON.parse(localStorage.getItem(key)??"null")?.snapshot;}catch{}
    if(prior){
      const identical=await Promise.all([fingerprint(prior),fingerprint(p.snapshot)]).then(([a,b])=>a===b,()=>false);
      if(!active)return;
      if(!identical)setDraft(prior);
    }
    setDoc(p);
  }).catch(e=>{if(active)setError(e.message||"Unable to load project.");});
  return()=>{active=false;};
 },[id,user]);
 if(error)return <main className="grid min-h-screen place-content-center gap-3 p-6"><h1 className="text-xl font-semibold">Project unavailable</h1><p>{error}</p><a className="underline" href="/dashboard">Back to workspace</a></main>;
 if(!doc)return <main className="grid min-h-screen place-content-center">Loading cloud project…</main>;
 if(draft&&doc.role!=="viewer")return <main className="grid min-h-screen place-content-center gap-3 p-6 max-w-xl mx-auto"><h1 className="text-xl font-semibold">Unsynced changes found</h1><p>A previous editing session left a local draft. Preserve it as a new project or continue with the saved cloud version.</p><button className="site-button site-button-primary" disabled={busy} onClick={()=>{setBusy(true);const parsed=snapshotSchema.safeParse(draft);if(!parsed.success){setError("This draft could not be validated.");return;}void createCloud((doc.name+" recovered").slice(0,80),doc.description,parsed.data).then(p=>{localStorage.removeItem(keyOf(user,doc.id)+":draft");location.replace("/editor?project="+p.id);}).catch(()=>{setBusy(false);alert("Unable to save copy. The draft remains on this browser.");});}}>Save draft as new project</button><button className="site-button site-button-outline" disabled={busy} onClick={()=>{if(confirm("Discard the local draft and open the cloud version?")){localStorage.removeItem(keyOf(user,doc.id)+":draft");setDraft(undefined);}}}>Use cloud version</button></main>;
 if(doc.role==="viewer")return <main className="p-6 grid gap-3"><header className="flex justify-between items-center"><div><h1 className="text-2xl font-semibold">{doc.name}</h1><p>Shared project · Read-only</p></div><a className="underline" href="/dashboard">Workspace</a></header><DiagramPicture diagram={doc.snapshot.diagram} offsets={doc.snapshot.offsets} className="w-full h-auto max-h-[80vh]"/></main>;
 return <App key={doc.id} cloud={doc}/>;
}
