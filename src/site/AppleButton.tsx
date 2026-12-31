import { faApple } from "@awesome.me/kit-ab2f5093a4/icons/classic/brands";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";
import { account } from "@/accounts/client";
import { socialCallbacks } from "./post-signin";

export function AppleButton({onError,callbackURL="/dashboard"}:{onError:(message:string)=>void;callbackURL?:string}) {
    const [ready,setReady]=useState(false);
    const [busy,setBusy]=useState(false);
    useEffect(()=>{
        let mounted=true;
        fetch("/api/auth/options",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(o=>{if(mounted)setReady(o?.apple===true);}).catch(()=>{});
        return ()=>{mounted=false;};
    },[]);
    const signIn=async()=>{
        setBusy(true);
        try {
            const {error}=await account.signIn.social({provider:"apple",...socialCallbacks(location.origin, callbackURL)});
            if(error){onError(error.message||"Apple sign-in failed. Try again.");setBusy(false);}
        } catch {onError("Apple sign-in is unavailable. Try again.");setBusy(false);}
    };
    return <button type="button" onClick={()=>void signIn()} disabled={!ready||busy} aria-busy={busy}
        title={ready?"Sign in with Apple":"Apple sign-in is not yet configured for this domain"}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-black px-5 py-2.5 text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 disabled:opacity-50">
        <FontAwesomeIcon icon={faApple} className="text-lg"/> {busy?"Connecting to Apple…":"Sign in with Apple"}
    </button>;
}
