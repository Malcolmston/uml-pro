import {useEffect,useState} from "react";
import {PLANS,allowance,usd,type BillingStatus,type Plan} from "@/billing/plans";
export function PricingCards({billing,onChoose,pending=false}:{billing?:BillingStatus;onChoose?:(p:Plan)=>void;pending?:boolean}){
    return <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {PLANS.map(plan=><article key={plan} className="rounded-xl border bg-white p-5 grid gap-3 text-slate-900">
            <h3 className="font-semibold">{plan===0?"Free":"AI "+usd(plan*1_000_000).replace(".00","")}</h3>
            <div className="text-3xl font-semibold">${plan}<span className="text-sm font-normal text-slate-500"> / month</span></div>
            <p className="text-sm">{usd(allowance(plan))} in monthly AI credits</p>
            <p className="text-sm text-slate-500">{plan===0?"Economy models":"All supported chat models"} · Read-only assistant</p>
            {onChoose?<button className="site-button site-button-outline" disabled={pending||!plan||!billing?.checkout||billing.plan===plan} onClick={()=>onChoose(plan)}>{billing?.plan===plan?"Current plan":!plan?"Free tier":!billing?.checkout?"Checkout unavailable":"Choose plan"}</button>:<a className="site-button site-button-outline" href="/dashboard#billing">View plans</a>}
        </article>)}
    </div>;
}
export function BillingPanel(){
    const [billing,setBilling]=useState<BillingStatus>();
    const [error,setError]=useState("");
    const [pending,setPending]=useState(false);
    useEffect(()=>{let alive=true;fetch("/api/billing",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error();return r.json();}).then(b=>{if(alive)setBilling(b)}).catch(()=>{if(alive)setError("Billing is temporarily unavailable.")});return()=>{alive=false};},[]);
    async function open(action:"portal"|"checkout",plan?:Plan){
        setPending(true);setError("");
        try{
            const response=await fetch("/api/billing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,plan})});
            const payload=await response.json();
            if(!response.ok)throw new Error(payload.error);
            const url=new URL(payload.url);
            if(url.protocol!=="https:"||!["checkout.stripe.com","billing.stripe.com"].includes(url.hostname))throw new Error("Invalid checkout link");
            location.assign(url.href);
        }catch(e){setError(e instanceof Error?e.message:"Checkout unavailable");setPending(false);}
    }
    return <section id="billing" className="mt-10 grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-semibold">AI plans and credits</h2><p className="text-sm text-slate-500">Monthly credits reset at renewal. No automatic overage charges.</p></div>{billing?.checkout&&<button className="site-button site-button-outline" disabled={pending} onClick={()=>void open("portal")}>Manage subscription</button>}</div>
        {billing&&<div className="rounded-xl border bg-white p-5 grid gap-2"><strong>{usd(billing.remaining)} available of {usd(billing.allowance)}</strong><progress className="w-full" value={billing.remaining} max={billing.allowance}/><p className="text-sm text-slate-500">{usd(billing.reserved)} reserved · Renews {new Date(billing.renews).toLocaleDateString()}</p>{billing.checkout&&<p className="text-sm">Stripe test checkout — no real charges.</p>}</div>}
        {error&&<p role="alert" className="text-red-700">{error}</p>}
        <PricingCards billing={billing} pending={pending} onChoose={p=>void open("checkout",p)}/>
    </section>;
}
