import { useEffect,useState } from "react";
import {passkeyReturn} from "@/accounts/passkeys";
import { account } from "@/accounts/client";
import { Field } from "@/components/Field";
import { Input } from "@/components/ui/input";
import { AccountPage } from "./AccountPage";
import { GoogleButton } from "./GoogleButton";
import { AppleButton } from "./AppleButton";
import { postSignInPath, signupPath } from "./post-signin";

const next = postSignInPath(location.search);
const reauth=next===passkeyReturn&&new URLSearchParams(location.search).get("reauth")==="passkey";
const cameBack = new URLSearchParams(location.search).has("error");

const resetToken=new URLSearchParams(location.hash.slice(1)).get("reset");
if(resetToken)history.replaceState(null,"",location.pathname+"?recover=1");
export function SignIn(){return resetToken||new URLSearchParams(location.search).has("recover")?<RecoveryPage/>:<NormalSignIn/>;}
function RecoveryPage(){
    const [available,setAvailable]=useState<boolean>();const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [done,setDone]=useState(false);
    useEffect(()=>{fetch("/api/auth/options",{cache:"no-store"}).then(async(r):Promise<{recovery?:boolean}>=>r.ok?await r.json() as {recovery?:boolean}:{}).then(o=>setAvailable(o.recovery===true)).catch(()=>setAvailable(false));},[]);
    const submit=async(data:FormData)=>{
        if(!available)return;setBusy(true);setError("");
        try{
            if(resetToken){
                const newPassword=String(data.get("password"));
                if(newPassword!==data.get("confirm"))throw Error("Passwords do not match.");
                const {error}=await account.resetPassword({token:resetToken,newPassword});
                if(error)throw Error("This recovery link is invalid or expired. Request a new link.");
            }else{
                await account.requestPasswordReset({email:String(data.get("email")).trim().toLowerCase(),redirectTo:location.origin+"/signin"});
            }
            setDone(true);
        }catch(e){setError(e instanceof Error?e.message:"Unable to continue.");}finally{setBusy(false);}
    };
    const back=<p className="mt-5 text-sm"><a className="underline" href="/signin">Back to sign in</a></p>;
    if(available===false)return <AccountPage title="Recovery unavailable" text="Password recovery is not configured yet." button="Back to sign in" busy={false} error="" onSubmit={()=>{location.replace("/signin");}}>{null}</AccountPage>;
    if(done)return <AccountPage title={resetToken?"Password updated":"Check your email"} text={resetToken?"Sign in with your new password. Other sessions have been revoked.":"If that address belongs to a verified password account, a recovery link will arrive shortly."} button="Sign in" busy={false} error="" onSubmit={()=>{location.replace("/signin");}}>{null}</AccountPage>;
    return <AccountPage title={resetToken?"Choose a new password":"Recover your account"} text={resetToken?"Your link expires after 15 minutes.":"Enter the verified email you added to your account."} button={resetToken?"Reset password":"Send recovery link"} busy={busy||available!==true} error={error} onSubmit={submit} after={back}>
        {resetToken?<><Field label="New password"><Input name="password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required/></Field><Field label="Confirm password"><Input name="confirm" type="password" minLength={8} maxLength={128} autoComplete="new-password" required/></Field></>:<Field label="Verified recovery email"><Input name="email" type="email" required autoComplete="email"/></Field>}
    </AccountPage>;
}
function NormalSignIn() {
    const { data: session, isPending } = account.useSession();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(cameBack ? "Social sign-in didn't work. Try again." : "");
    const [passkeyReady,setPasskeyReady]=useState(false);
    const [recoveryReady,setRecoveryReady]=useState(false);
    const [verify,setVerify]=useState(false);
    const [recovery,setRecovery]=useState(false);
    useEffect(()=>{fetch("/api/auth/options",{cache:"no-store"}).then(r=>r.ok?r.json() as Promise<{passkey?:boolean;recovery?:boolean}>:{} as {passkey?:boolean;recovery?:boolean}).then(o=>{setPasskeyReady(o.passkey===true&&!!window.PublicKeyCredential);setRecoveryReady(o.recovery===true);}).catch(()=>{});},[]);
    useEffect(() => {
        if (!reauth && !cameBack && !isPending && session && !busy) location.replace(session.user.username ? next : signupPath(next));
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
            if(error)throw Error("code" in error&&(error.code==="AUTH_CANCELLED"||error.code==="ERROR_CEREMONY_ABORTED")?"No passkey selected. Try again or sign in another way and add a passkey in Account settings.":error.message||"Passkey sign-in failed.");
            location.replace(next);
        }catch(e){setError(e instanceof Error?e.message:"Passkey sign-in failed.");}finally{setBusy(false);}
    };
    if(verify)return <AccountPage title="Verify your sign-in" text={recovery?"Enter one unused recovery code.":"Enter the six-digit code from your authenticator app."} button="Verify" busy={busy} error={error} onSubmit={verifyCode}
        after={<div className="mt-4 grid gap-2"><button className="underline text-sm" disabled={busy} type="button" onClick={()=>{setRecovery(!recovery);setError("");}}>{recovery?"Use authenticator code":"Use a recovery code"}</button><button type="button" disabled={busy} className="text-sm underline" onClick={()=>{setVerify(false);setError("");}}>Back to sign in</button></div>}>
        <Field label={recovery?"Recovery code":"Authenticator code"}><Input key={String(recovery)} name="code" autoComplete="one-time-code" required inputMode={recovery?"text":"numeric"} pattern={recovery?undefined:"[0-9]{6}"} maxLength={recovery?64:6}/></Field>
    </AccountPage>;
    return <AccountPage title={reauth?"Sign in again":"Sign in"} text={reauth?"Confirm your account to add a passkey. You’ll return to Sign-in & security.":"Welcome back."} button="Sign in" busy={busy} error={error} onSubmit={signIn}
        after={<>{recoveryReady&&<p className="mt-3 text-sm"><a className="underline" href="/signin?recover=1">Forgot your password?</a></p>}{passkeyReady&&<button type="button" className="mt-4 w-full rounded-full border border-slate-900 px-5 py-2.5 text-sm font-semibold hover:bg-slate-900 hover:text-white" disabled={busy} onClick={()=>void signInPasskey()}>Sign in with passkey</button>}
            <GoogleButton onError={setError} callbackURL={next}/>
            <AppleButton onError={setError} callbackURL={next}/>
            <p className="mt-6 text-sm text-slate-600">New here? <a href={signupPath(next)} className="font-semibold text-slate-900 underline underline-offset-4">Create an account</a></p></>}>
        <Field label="Username"><Input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false}/></Field>
        <Field label="Password"><Input name="password" type="password" required autoComplete="current-password"/></Field>
    </AccountPage>;
}
