import { useEffect,useState } from "react";
import { account } from "@/accounts/client";
import { Field } from "@/components/Field";
import { Input } from "@/components/ui/input";
import { AccountPage } from "./AccountPage";
import { GoogleButton } from "./GoogleButton";
import { AppleButton } from "./AppleButton";
import { postSignInPath, signupPath } from "./post-signin";

const next = postSignInPath(location.search);
const cameBack = new URLSearchParams(location.search).has("error");

export function SignIn() {
    const { data: session, isPending } = account.useSession();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(cameBack ? "Social sign-in didn't work. Try again." : "");
    const [passkeyReady,setPasskeyReady]=useState(false);
    const [verify,setVerify]=useState(false);
    const [recovery,setRecovery]=useState(false);
    useEffect(()=>{fetch("/api/auth/options",{cache:"no-store"}).then(r=>r.ok?r.json() as Promise<{passkey?:boolean}>:{} as {passkey?:boolean}).then(o=>setPasskeyReady(o.passkey===true&&!!window.PublicKeyCredential)).catch(()=>{});},[]);
    useEffect(() => {
        if (!isPending && session && !busy) location.replace(session.user.username ? next : signupPath(next));
    }, [session, isPending, busy]);
    const signIn=async(data:FormData)=>{
        setBusy(true);setError("");
        try{
            const {data:result,error}=await account.signIn.username({username:String(data.get("username")).trim(),password:String(data.get("password"))});
            if(error)throw Error(error.message??"Sign-in failed.");
            if(result&&"twoFactorRedirect" in result&&result.twoFactorRedirect){setVerify(true);return;}
            location.replace(next);
        }catch(e){setError(e instanceof Error?e.message:"Sign-in failed.");}finally{setBusy(false);}
    };
    const verifyCode=async(data:FormData)=>{
        setBusy(true);setError("");
        try{
            const code=String(data.get("code")).trim();
            const {error}=recovery?await account.twoFactor.verifyBackupCode({code,trustDevice:false}):await account.twoFactor.verifyTotp({code,trustDevice:false});
            if(error)throw Error(error.message||"Invalid verification code.");
            location.replace(next);
        }catch(e){setError(e instanceof Error?e.message:"Verification failed.");}finally{setBusy(false);}
    };
    const signInPasskey=async()=>{
        setBusy(true);setError("");
        try{
            const {error}=await account.signIn.passkey();
            if(error)throw Error(error.message||"Passkey sign-in failed.");
            location.replace(next);
        }catch(e){setError(e instanceof Error?e.message:"Passkey sign-in failed.");}finally{setBusy(false);}
    };
    if(verify)return <AccountPage title="Verify your sign-in" text={recovery?"Enter one unused recovery code.":"Enter the six-digit code from your authenticator app."} button="Verify" busy={busy} error={error} onSubmit={verifyCode}
        after={<div className="mt-4 grid gap-2"><button className="underline text-sm" disabled={busy} type="button" onClick={()=>{setRecovery(!recovery);setError("");}}>{recovery?"Use authenticator code":"Use a recovery code"}</button><button type="button" disabled={busy} className="text-sm underline" onClick={()=>{setVerify(false);setError("");}}>Back to sign in</button></div>}>
        <Field label={recovery?"Recovery code":"Authenticator code"}><Input key={String(recovery)} name="code" autoComplete="one-time-code" required inputMode={recovery?"text":"numeric"} pattern={recovery?undefined:"[0-9]{6}"} maxLength={recovery?64:6}/></Field>
    </AccountPage>;
    return <AccountPage title="Sign in" text="Welcome back." button="Sign in" busy={busy} error={error} onSubmit={signIn}
        after={<>{passkeyReady&&<button type="button" className="mt-4 w-full rounded-full border border-slate-900 px-5 py-2.5 text-sm font-semibold hover:bg-slate-900 hover:text-white" disabled={busy} onClick={()=>void signInPasskey()}>Sign in with passkey</button>}
            <GoogleButton onError={setError} callbackURL={next}/>
            <AppleButton onError={setError} callbackURL={next}/>
            <p className="mt-6 text-sm text-slate-600">New here? <a href={signupPath(next)} className="font-semibold text-slate-900 underline underline-offset-4">Create an account</a></p></>}>
        <Field label="Username"><Input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false}/></Field>
        <Field label="Password"><Input name="password" type="password" required autoComplete="current-password"/></Field>
    </AccountPage>;
}
