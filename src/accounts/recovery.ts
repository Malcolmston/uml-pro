type Env=Record<string,string|undefined>;
type MailKind="verify"|"change"|"reset";
export type Recovery={origin:string;send:(kind:MailKind,email:string,url:string)=>Promise<void>};
export const realEmail=(email:string)=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&!email.toLowerCase().endsWith(".invalid");
export function recoveryConfig(env:Env):Recovery|undefined{
    const key=env.RESEND_MAIL_API?.trim(),from=env.RECOVERY_FROM_EMAIL?.trim();
    if(env.RECOVERY_ENABLED?.trim()!=="true"||!key||!from||!/^[-\w.+]+@(?:[\w-]+\.)?umlpro\.app$/i.test(from))return;
    const origin=env.VERCEL_ENV==="production"?"https://www.umlpro.app":env.VERCEL_ENV==="preview"?"https://dev.umlpro.app":"http://localhost:3000";
    return {origin,async send(kind,email,url){
        if(!realEmail(email))return;
        const link=new URL(url);
        if(link.origin!==origin)throw Error("Invalid recovery URL");
        const subject=kind==="reset"?"Reset your UML Pro password":kind==="change"?"Confirm your UML Pro email change":"Verify your UML Pro email";
        const text=subject+"\n\n"+link.href+"\n\nIf you did not request this change, ignore this message. Do not forward this link.";
        const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({from:"UML Pro <"+from+">",to:[email],subject,text}),signal:AbortSignal.timeout(8000)});
        if(!response.ok)throw Error("Recovery email delivery failed");
    }};
}
export const recovery=recoveryConfig(process.env);
