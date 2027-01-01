import {AppBoundary,initBrowserMonitoring} from "./observability/browser";
import {useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {DiagramPicture} from "./components/DiagramPicture";
import {projectAction} from "./projects/client";
import type {ProjectDocument} from "./projects/contracts";
import "./index.css";
function Shared(){
 const [doc,setDoc]=useState<ProjectDocument>(),[error,setError]=useState("");
 useEffect(()=>{const token=location.hash.slice(1);if(!token){setError("This sharing link is incomplete.");return;}void projectAction({action:"publicRead",token}).then(setDoc).catch(()=>setError("This sharing link is unavailable or has been disabled."));},[]);
 return <main className="p-6 grid gap-5"><header className="flex justify-between items-center"><div><h1 className="text-2xl font-semibold">{doc?.name??"Shared diagram"}</h1><p className="text-slate-600">{doc?.description??"Read-only project"}</p></div><a href="/" className="underline">UML Pro</a></header>{error?<p role="alert">{error}</p>:doc?<><div className="min-h-80 overflow-auto border rounded-xl diagram-grid p-4"><DiagramPicture diagram={doc.snapshot.diagram} offsets={doc.snapshot.offsets} className="w-full h-auto max-h-[80vh]"/></div><p className="text-sm text-slate-600">Read-only link · Version {doc.revision}</p></>:<p role="status">Loading shared diagram…</p>}</main>;
}
await initBrowserMonitoring();
createRoot(document.getElementById("root")!).render(<AppBoundary><Shared/></AppBoundary>);
