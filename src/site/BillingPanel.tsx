import {useCallback,useEffect,useState} from "react";
import {EmbeddedCheckoutPanel,type CheckoutDetails} from "./EmbeddedCheckoutPanel";
import {PLANS,allowance,usd,type BillingStatus,type Plan} from "@/billing/plans";
export function PricingCards({billing,onChoose,pending=false}:{billing?:BillingStatus;onChoose?:(p:Plan)=>void;pending?:boolean}){
    return <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {PLANS.map(plan=><article key={plan} className="rounded-xl border bg-white p-5 grid gap-3 text-slate-900">
            <h3 className="font-semibold">{plan===0?"Free":"AI "+usd(plan*1_000_000).replace(".00","")}</h3>
            <div className="text-3xl font-semibold">${plan}<span className="text-sm font-normal text-slate-500"> / month</span></div>
            <p className="text-sm">{usd(allowance(plan))} in monthly AI credits</p>
            <p className="text-sm text-slate-500">{plan===0?"Economy models":"All supported chat models"} · Read-only assistant</p>
            {onChoose?<button className="site-button site-button-outline" disabled={pending||!plan||!billing?.checkout||billing?.paymentReviewRequired||billing.plan!==0} onClick={()=>onChoose(plan)}>{billing?.plan===plan?"Current plan":!plan?"Free tier":!billing?.checkout?"Checkout unavailable":billing.plan!==0?"Manage subscription":"Choose plan"}</button>:<a className="site-button site-button-outline" href="/account#billing">View plans</a>}
        </article>)}
    </div>;
}
export function BillingPanel(){
    const [billing,setBilling]=useState<BillingStatus>();
    const [error,setError]=useState("");
    const [pending,setPending]=useState(false);
    const [checkoutDetails,setCheckoutDetails]=useState<CheckoutDetails>();
    const [processing,setProcessing]=useState(false);
    const refresh=useCallback(async()=>{
        const r=await fetch("/api/billing",{cache:"no-store"});
        if(!r.ok)throw new Error();
        return await r.json() as BillingStatus;
    },[]);
    useEffect(()=>{
        if(!processing)return;
        let alive=true;
        let tries=0;
        const timer=setInterval(async()=>{
            if(!alive)return;
            try{
                const updated=await refresh();
                if(!alive)return;
                setBilling(updated);
                if(updated.plan!==0){clearInterval(timer);setProcessing(false);return;}
            }catch{}
            if(++tries>=15){clearInterval(timer);setProcessing(false);if(alive)setError("Payment is awaiting confirmation. Refresh your account later.");}
        },2000);
        return()=>{alive=false;clearInterval(timer);};
    },[processing,refresh]);
    const completed=useCallback(()=>{
        setCheckoutDetails(undefined);setProcessing(true);
        history.replaceState(history.state,"","/account?billing=success#billing");
    },[]);
    const canceled=useCallback(()=>{
        setCheckoutDetails(undefined);
        history.replaceState(history.state,"","/account?billing=cancel#billing");
    },[]);
    useEffect(()=>{let alive=true;fetch("/api/billing",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error();return r.json();}).then(b=>{if(alive)setBilling(b)}).catch(()=>{if(alive)setError("Billing is temporarily unavailable.")});return()=>{alive=false};},[]);
    async function open(action:"portal"|"checkout",plan?:Plan){
        setPending(true);setError("");
        try{
            const response=await fetch("/api/billing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,plan})});
            const payload=await response.json();
            if(!response.ok)throw new Error(payload.error);
            if(action==="checkout"){
                if(typeof payload.clientSecret!=="string"||!payload.clientSecret.startsWith(billing?.checkoutMode==="live"?"cs_live_":"cs_test_")||
                    typeof payload.publishableKey!=="string"||!payload.publishableKey.startsWith(billing?.checkoutMode==="live"?"pk_live_":"pk_test_"))throw new Error("Invalid checkout");
                setCheckoutDetails({clientSecret:payload.clientSecret,publishableKey:payload.publishableKey});
                setPending(false);
                return;
            }
            const url=new URL(payload.url);
            if(url.protocol!=="https:"||url.hostname!=="billing.stripe.com")throw new Error("Invalid checkout link");
            location.assign(url.href);
        }catch(e){setError(e instanceof Error?e.message:"Checkout unavailable");setPending(false);}
    }
    return <section id="billing" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-semibold">AI plans and credits</h2><p className="text-sm text-slate-500">Monthly credits reset at renewal. No automatic overage charges.</p></div>{billing?.portal&&<button className="site-button site-button-outline" disabled={pending||!!checkoutDetails||processing} onClick={()=>void open("portal")}>Manage subscription</button>}</div>
        {billing&&<div className="rounded-xl border bg-white p-5 grid gap-2"><strong>{usd(billing.remaining)} available of {usd(billing.allowance)}</strong><progress className="w-full" value={billing.remaining} max={billing.allowance}/><p className="text-sm text-slate-500">{usd(billing.reserved)} reserved · Renews {new Date(billing.renews).toLocaleDateString()}</p>{billing.checkout&&<p className="text-sm">{billing.checkoutMode==="live"?"Secure tax-inclusive Stripe subscription checkout.":"Stripe test checkout — no real charges."}</p>}</div>}
        {billing?.paymentReviewRequired&&<p role="alert" className="text-sm text-red-700">AI billing is paused for payment review. Contact malcolmstone11@gmail.com. Your projects remain accessible.</p>}{billing?.paymentAttention&&!billing?.paymentReviewRequired&&<p role="alert" className="text-sm text-amber-700">A payment needs attention. Manage your subscription to update your payment details.</p>}{error&&<p role="alert" className="text-red-700">{error}</p>}
        {processing&&<p role="status">Payment received. Waiting for Stripe to confirm your AI credits.</p>}
        {checkoutDetails?<EmbeddedCheckoutPanel details={checkoutDetails} onComplete={completed} onCancel={canceled}/>:<PricingCards billing={billing} pending={pending||processing} onChoose={p=>void open("checkout",p)}/>}
    </section>;
}
