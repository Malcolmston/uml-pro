import {Choice} from "@/components/ui/select";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {needsRecentLogin,passkeyReauthPath} from "@/accounts/passkeys";
import { account } from "@/accounts/client";
import { useAccountId } from "@/accounts/RequireSession";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/Field";
import { usd } from "@/billing/plans";
import { listCloud, projectAction } from "@/projects/client";
import type { CloudProject } from "@/projects/contracts";
import QRCode from "qrcode";
import { Header } from "./Header";
import { Page } from "./Page";
import { BillingPanel } from "./BillingPanel";

const sections = [["profile","Profile"],["security","Sign-in & security"],["billing","AI plans & usage"],["projects","Projects & privacy"]] as const;
const block="rounded-xl border bg-white p-5 sm:p-6 grid gap-4";
const button="site-button site-button-outline";
const primary="site-button site-button-primary";
type Note={text:string;error?:boolean};
function Notice({note}:{note?:Note}) {return note?<p role={note.error?"alert":"status"} className={note.error?"text-sm text-red-700":"text-sm text-emerald-700"}>{note.text}</p>:null;}
function Section({title,description,children}:{title:string;description?:string;children:ReactNode}){
    return <section className={block}><div><h2 className="text-xl font-semibold">{title}</h2>{description&&<p className="text-sm text-slate-600 mt-1">{description}</p>}</div>{children}</section>;
}
type Linked={providerId:string};
type Key={id:string;name?:string|null;createdAt?:Date|string|null};
type Enrollment={qr:string;uri:string;codes:string[]};
type Usage={model:string;createdAt:string;cost:number|null;reserved:number;status:"settled"|"reserved"};

function Profile(){
    const {data:session,refetch}=account.useSession();
    const [note,setNote]=useState<Note>(); const [busy,setBusy]=useState(false);
    if(!session)return null;
    const user=session.user;
    async function save(e:FormEvent<HTMLFormElement>){
        e.preventDefault();setBusy(true);setNote(undefined);
        const form=new FormData(e.currentTarget);
        try{
            const {error}=await account.updateUser({name:String(form.get("name")).trim(),username:String(form.get("username")).trim(),age:Number(form.get("age"))});
            if(error)throw Error(error.message||"Could not save profile");
            await refetch();setNote({text:"Profile updated."});
        }catch(e){setNote({text:e instanceof Error?e.message:"Unable to update profile",error:true});}finally{setBusy(false);}
    }
    return <Section title="Personal information" description="This information belongs to your individual account.">
        <form onSubmit={save} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name"><Input name="name" required defaultValue={user.name} maxLength={80} autoComplete="name"/></Field>
                <Field label="Username"><Input name="username" required defaultValue={user.displayUsername??user.username??""} minLength={3} maxLength={30} pattern="\w+" autoComplete="username"/></Field>
                <Field label="Age"><Input name="age" required type="number" min={13} max={120} defaultValue={user.age??""}/></Field>
                {user.email&&!user.email.endsWith("@accounts.invalid")&&<Field label="Linked email"><Input readOnly value={user.email}/></Field>}
            </div>
            <div className="flex items-center gap-4"><button className={primary} disabled={busy} type="submit">Save profile</button><Notice note={note}/></div>
        </form>
    </Section>;
}

function RecoveryEmail(){
    const {data:session}=account.useSession();const [enabled,setEnabled]=useState(false);const [busy,setBusy]=useState(false);const [note,setNote]=useState<Note>();
    useEffect(()=>{fetch("/api/auth/options",{cache:"no-store"}).then(async(r):Promise<{recovery?:boolean}>=>r.ok?await r.json() as {recovery?:boolean}:{}).then(o=>setEnabled(o.recovery===true)).catch(()=>{});},[]);
    if(!enabled||!session)return null;
    const user=session.user,real=!!user.email&&!user.email.endsWith(".invalid");
    async function change(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setNote(undefined);const f=new FormData(e.currentTarget);
        try{const {error}=await account.changeEmail({newEmail:String(f.get("email")).trim().toLowerCase(),callbackURL:location.origin+"/account#security"});if(error)throw Error(error.message||"Sign in again and retry.");setNote({text:"Check your inbox for confirmation steps. If you already have a verified email, confirm there first."});}
        catch(e){setNote({text:e instanceof Error?e.message:"Unable to update email.",error:true});}finally{setBusy(false);}
    }
    async function verify(){setBusy(true);setNote(undefined);try{const {error}=await account.sendVerificationEmail({email:user.email,callbackURL:location.origin+"/account#security"});if(error)throw Error(error.message||"Unable to send verification.");setNote({text:"Check your inbox and verify this address."});}catch(e){setNote({text:e instanceof Error?e.message:"Unable to send verification.",error:true});}finally{setBusy(false);}}
    return <Section title="Recovery email" description="Verify an email address to reset a forgotten password. Sign in again before changing this address.">
        <p className="text-sm">{real?user.email+(user.emailVerified?" · Verified":" · Verification required"):"No recovery email configured."}</p>
        {real&&!user.emailVerified&&<button type="button" className={button} disabled={busy} onClick={()=>void verify()}>Send verification email</button>}
        <form className="grid gap-3" onSubmit={change}><Field label={real?"New recovery email":"Recovery email"}><Input name="email" type="email" required autoComplete="email"/></Field><div><button className={button} disabled={busy} type="submit">{real?"Change email":"Add recovery email"}</button></div></form><Notice note={note}/>
    </Section>;
}
function Security(){
    const {data:session,refetch}=account.useSession();
    const [linked,setLinked]=useState<Linked[]>([]);
    const [keys,setKeys]=useState<Key[]>([]);
    const [canPasskey,setCanPasskey]=useState(false);
    const [passkeyNote,setPasskeyNote]=useState<Note>();
    const [reauth,setReauth]=useState(false);
    const needsLogin=reauth||needsRecentLogin(session?.session.createdAt);
    const [loading,setLoading]=useState(true);
    const [note,setNote]=useState<Note>();const [busy,setBusy]=useState(false);
    const [enroll,setEnroll]=useState<Enrollment>();
    const [backup,setBackup]=useState<string[]>([]);
    const passwordBased=linked.some(i=>i.providerId==="credential");
    const google=linked.some(i=>i.providerId==="google");
    const apple=linked.some(i=>i.providerId==="apple");
    const enabled=!!session?.user.twoFactorEnabled;
    async function refresh(){
        let options:{passkey?:boolean}={};
        try{const r=await fetch("/api/auth/options",{cache:"no-store"});if(r.ok)options=await r.json();}catch{}
        setCanPasskey(!!options.passkey&&!!window.PublicKeyCredential);
        const providers=await account.listAccounts();
        if(providers.error)throw Error(providers.error.message||"Cannot load login methods");
        setLinked(providers.data??[]);
        if(options.passkey){const list=await account.passkey.listUserPasskeys();if(list.error)setPasskeyNote({error:true,text:"Unable to load your passkeys. Reload to try again."});else setKeys(list.data??[]);}
        setLoading(false);
    }
    useEffect(()=>{void refresh().catch(()=>{setLoading(false);setNote({text:"Login methods could not be loaded.",error:true});});},[]);
    const action=async(fn:()=>Promise<void>)=>{setBusy(true);setNote(undefined);try{await fn();}catch(e){setNote({text:e instanceof Error?e.message:"The security change failed.",error:true});}finally{setBusy(false);}};
    const addKey=()=>void action(async()=>{
        setPasskeyNote(undefined);
        try{
            const {error}=await account.passkey.addPasskey({name:session?.user.displayUsername||session?.user.username||"UML Pro"});
            if(error){
                if(("code" in error&&error.code==="SESSION_NOT_FRESH")||error.status===401){setReauth(true);return;}
                throw Error(error.message||"Passkey registration failed.");
            }
            setPasskeyNote({text:"Passkey registered. You can use it the next time you sign in."});
            await refresh();
        }catch(e){setPasskeyNote({error:true,text:e instanceof Error?e.message:"Unable to register this passkey. Please try again."});}
    });
    const removeKey=(id:string)=>{if(!confirm("Remove this passkey? Keep another working sign-in method."))return;void action(async()=>{
        setPasskeyNote(undefined);
        const {error}=await account.passkey.deletePasskey({id});
        if(error){setPasskeyNote({error:true,text:error.message||"Unable to remove passkey"});return;}
        setPasskeyNote({text:"Passkey removed."});await refresh();
    });};
    const setup=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);e.currentTarget.reset();void action(async()=>{
        const {data,error}=await account.twoFactor.enable({password:String(f.get("password")),issuer:"UML Pro",method:"totp"});
        if(error||!data||!("totpURI" in data))throw Error(error?.message||"Unable to start authenticator enrollment.");
        const uri=String(data.totpURI);const codes="backupCodes"in data&&Array.isArray(data.backupCodes)?data.backupCodes:[];
        const qr=await QRCode.toDataURL(uri,{width:200,margin:2});
        setEnroll({uri,qr,codes});setBackup([]);
    });};
    const verify=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);void action(async()=>{
        const {error}=await account.twoFactor.verifyTotp({code:String(f.get("code")),trustDevice:false});
        if(error)throw Error(error.message||"Invalid authenticator code.");
        setBackup(enroll?.codes??[]);setEnroll(undefined);await refetch();setNote({text:"Authenticator verification enabled."});
    });};
    const disable=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(!confirm("Turn off authenticator verification for password sign-in?"))return;const f=new FormData(e.currentTarget);e.currentTarget.reset();void action(async()=>{
        const {error}=await account.twoFactor.disable({password:String(f.get("password"))});if(error)throw Error(error.message||"Unable to turn off verification.");setEnroll(undefined);setBackup([]);await refetch();setNote({text:"Authenticator verification turned off."});
    });};
    const changePassword=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);e.currentTarget.reset();void action(async()=>{
        const newPassword=String(f.get("newPassword"));if(newPassword!==f.get("confirmPassword"))throw Error("New passwords do not match.");
        const {error}=await account.changePassword({currentPassword:String(f.get("currentPassword")),newPassword,revokeOtherSessions:true});
        if(error)throw Error(error.message||"Unable to change password.");setNote({text:"Password updated. Other sessions revoked."});
    });};
    return <div className="grid gap-4">
        <Section title="Login methods" description="Methods linked to this account.">
            {loading?<p className="text-sm text-slate-500">Loading login methods…</p>:<div className="grid gap-2">{passwordBased&&<div className="flex justify-between border-b pb-3"><strong>Username and password</strong><span className="text-sm text-emerald-700">Connected</span></div>}{google&&<div className="flex justify-between border-b pb-3"><strong>Google</strong><span className="text-sm text-emerald-700">Connected</span></div>}{apple&&<div className="flex justify-between border-b pb-3"><strong>Apple</strong><span className="text-sm text-emerald-700">Connected</span></div>}{!linked.length&&<p className="text-sm text-slate-500">No linked provider details available.</p>}</div>}
        </Section>
        <Section title="Passkeys" description="Sign in using your device's fingerprint, face recognition, screen lock or security key. Your biometric data stays on your device.">
            {keys.length>0&&<ul className="grid gap-2">{keys.map(k=><li key={k.id} className="flex justify-between items-center gap-4 border rounded-lg p-3"><span>{k.name||"Passkey"}{k.createdAt&&<small className="ml-2 text-slate-500">{new Date(k.createdAt).toLocaleDateString()}</small>}</span><button type="button" disabled={busy} className={button} onClick={()=>removeKey(k.id)}>Remove</button></li>)}</ul>}
            {!canPasskey ? <p className="text-sm text-slate-500">{loading?"Checking passkey support…":"Passkeys need a supported browser and the stable secure app domain."}</p>
                :needsLogin?<div className="grid justify-items-start gap-3">
                    <p className="text-sm">For your security, sign in again before adding a passkey. Then select Add passkey here.</p>
                    <a className={primary} href={passkeyReauthPath()}>Sign in again</a>
                </div>:<div><button type="button" className={primary} onClick={addKey} disabled={busy}>Add passkey</button></div>}
            <Notice note={passkeyNote}/>
        </Section>
        <Section title="Authenticator codes" description="Time-based one-time passwords from an authenticator app, plus recovery codes. Used for username/password sign-in.">
            <p className="text-sm font-medium">{enabled?"Enabled":"Not enabled"}</p>
            {!passwordBased?<p className="text-sm text-slate-600">Your social sign-in provider manages its own verification. You can register an app passkey above. Authenticator codes here apply to password-based login.</p>:enroll?<form onSubmit={verify} className="grid gap-3">
                <img src={enroll.qr} alt="Authenticator setup QR code" className="w-48 h-48 border rounded"/>
                <p className="text-sm">Scan in your authenticator app, then enter the six-digit code.</p>
                <Field label="Setup URI (manual setup)"><Input readOnly value={enroll.uri}/></Field>
                <Field label="Verification code"><Input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"/></Field>
                <div className="flex gap-2"><button className={primary} type="submit" disabled={busy}>Verify and enable</button><button className={button} type="button" disabled={busy} onClick={()=>setEnroll(undefined)}>Cancel</button></div>
            </form>:<form onSubmit={enabled?disable:setup} className="grid gap-3">
                <Field label="Confirm password"><Input name="password" type="password" autoComplete="current-password" required/></Field>
                <div><button className={button} disabled={busy} type="submit">{enabled?"Disable authenticator codes":"Set up authenticator codes"}</button></div>
            </form>}
            {backup.length>0&&<div className="rounded-lg border p-4 grid gap-3"><strong>Save your recovery codes now</strong><p className="text-sm">Each code can be used once. Keep them in a secure password manager. They will disappear when you leave this screen.</p><div className="grid grid-cols-2 gap-2 font-mono text-sm">{backup.map(c=><span key={c}>{c}</span>)}</div><button className={button} type="button" onClick={()=>setBackup([])}>I've saved my codes</button></div>}
        </Section>
        {passwordBased&&<RecoveryEmail/>}
        {passwordBased&&<Section title="Change password"><form onSubmit={changePassword} className="grid gap-3"><Field label="Current password"><Input required name="currentPassword" type="password" autoComplete="current-password"/></Field><div className="grid gap-3 sm:grid-cols-2"><Field label="New password"><Input required name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128}/></Field><Field label="Confirm new password"><Input required name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128}/></Field></div><div><button className={button} type="submit" disabled={busy}>Change password</button></div></form></Section>}
        <Notice note={note}/>
    </div>;
}
function UsageHistory(){
    const [items,setItems]=useState<Usage[]>();const [error,setError]=useState(false);
    useEffect(()=>{fetch("/api/account/usage",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();return r.json()}).then(d=>setItems(d.items)).catch(()=>setError(true));},[]);
    return <Section title="Recent usage" description="Your individual AI requests and metered charges. No chat content is stored here.">
        {error?<p role="alert" className="text-sm text-red-700">Usage history is temporarily unavailable.</p>:!items?<p className="text-sm">Loading usage…</p>:!items.length?<p className="text-sm text-slate-500">No AI requests yet.</p>:<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b text-slate-600"><th className="p-2">Date</th><th className="p-2">Model</th><th className="p-2">Usage</th><th className="p-2">Status</th></tr></thead><tbody>{items.map((i,index)=><tr key={i.createdAt+index} className="border-b"><td className="p-2 whitespace-nowrap">{new Date(i.createdAt).toLocaleString()}</td><td className="p-2">{i.model}</td><td className="p-2">{usd(i.cost??i.reserved)}</td><td className="p-2">{i.status==="settled"?"Charged":"Reserved"}</td></tr>)}</tbody></table></div>}
    </Section>;
}
function Projects(){
    const id=useAccountId()!;const {data:session,refetch}=account.useSession();
    const [days,setDays]=useState(session?.user.retentionDays??0);const [note,setNote]=useState<Note>();const [busy,setBusy]=useState(false);
    const [projects,setProjects]=useState<CloudProject[]>([]);
    useEffect(()=>{void listCloud().then(p=>setProjects(p.filter(x=>x.role==="owner"))).catch(()=>setNote({text:"Unable to load cloud projects.",error:true}));},[id]);
    const candidates=days?projects.filter(p=>p.updated>0&&Date.now()-p.updated>=days*86400000):[];
    async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);try{const {error}=await account.updateUser({retentionDays:days});if(error)throw Error(error.message||"Unable to save retention settings");await refetch();setNote({text:"Retention preference saved. Projects are never deleted automatically."});}catch(e){setNote({text:e instanceof Error?e.message:"Unable to save settings",error:true});}finally{setBusy(false);}}
    async function clean(){if(!candidates.length||!confirm("Remove "+candidates.length+" inactive cloud projects? Public sharing links will be disabled."))return;setBusy(true);try{for(const p of candidates)await projectAction({action:"delete",id:p.id,revision:p.revision});setNote({text:"Inactive projects removed."});}catch(e){setNote({text:e instanceof Error?e.message:"Some projects could not be removed.",error:true});}finally{setBusy(false);setProjects((await listCloud().catch(()=>[])).filter(p=>p.role==="owner"));}}
    return <div className="grid gap-4"><Section title="Project retention" description="Select an inactivity period and review cloud projects before removing them. Your existing browser originals are not deleted.">
        <form onSubmit={save} className="grid gap-3"><label className="grid gap-1 font-medium text-sm">Inactivity threshold<Choice className="border rounded-lg p-2" value={days} onValueChange={selected=>setDays(Number(selected))}><option value={0}>Keep indefinitely</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option></Choice></label><div className="flex flex-wrap gap-3"><button className={primary} disabled={busy} type="submit">Save retention</button><button className={button} type="button" disabled={!candidates.length} onClick={()=>void clean()}>Review &amp; remove {candidates.length} inactive projects</button></div></form>{candidates.length>0&&<ul className="text-sm">{candidates.map(p=><li key={p.id}>{p.name} · {new Date(p.updated).toLocaleDateString()}</li>)}</ul>}<Notice note={note}/>
    </Section><Section title="Account and project privacy"><div className="flex flex-wrap justify-between items-center"><strong>Account visibility</strong><span className="rounded-full bg-slate-100 px-3 py-1 text-sm">Private</span></div><div className="flex flex-wrap justify-between items-center"><strong>Projects</strong><span className="rounded-full bg-slate-100 px-3 py-1 text-sm">Private by default · cloud storage</span></div><p className="text-sm text-slate-600">Only projects you choose to publish appear in the gallery with your username. Private and unlisted projects share your private allowance. Manage visibility and collaborators in your workspace. Assistant chats are private to your account and count toward your cloud storage. Reopen or delete them from Chat history in the project.</p><p className="text-sm text-slate-600"><strong>Diagnostics</strong> · We send action names, an opaque account ID, project role and plan when available to Sentry to troubleshoot problems. These logs exclude email addresses, passwords, payment details, chat text and diagram contents.</p></Section></div>;
}
export function SettingsPage(){
    const select=()=>{const h=location.hash.slice(1);return sections.some(([id])=>id===h)?h:"profile";};
    const [section,setSection]=useState(select);
    useEffect(()=>{const change=()=>setSection(select());window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change);},[]);
    return <Page><Header tabs={[["Workspace","/dashboard"],["Gallery","/gallery"]]}/><main className="workspace-layout"><aside className="workspace-sidebar" aria-label="Account navigation"><p>ACCOUNT</p>{sections.map(([id,label])=><a key={id} href={"#"+id} className={section===id?"workspace-active":""} aria-current={section===id?"page":undefined}>{label}</a>)}<a href="/dashboard">Back to workspace</a></aside><section className="workspace-main grid gap-5 content-start" aria-labelledby="account-title">{section!=="billing"&&<div><h1 id="account-title" className="text-3xl font-semibold">{sections.find(([id])=>id===section)?.[1]}</h1><p className="text-slate-500">Manage your UML Pro account.</p></div>}{section==="profile"?<Profile/>:section==="security"?<Security/>:section==="billing"?<><BillingPanel/><UsageHistory/></>:<Projects/>}</section></main></Page>;
}
