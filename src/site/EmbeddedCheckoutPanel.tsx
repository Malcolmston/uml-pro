import {useEffect,useMemo,useState} from "react";
import {loadStripe} from "@stripe/stripe-js/pure";
import type {Stripe} from "@stripe/stripe-js";
import {EmbeddedCheckout,EmbeddedCheckoutProvider} from "@stripe/react-stripe-js";

export type CheckoutDetails = {clientSecret:string;publishableKey:string};
const clients = new Map<string,Promise<Stripe|null>>();
function stripeClient(key:string){
    let client=clients.get(key);
    if(!client){client=loadStripe(key);clients.set(key,client);}
    return client;
}

export function EmbeddedCheckoutPanel({details,onComplete,onCancel}:{details:CheckoutDetails;onComplete:()=>void;onCancel:()=>void}){
    const [stripe,setStripe]=useState<Stripe|null>(null);
    const [failed,setFailed]=useState(false);
    useEffect(()=>{
        let alive=true;
        stripeClient(details.publishableKey).then(client=>{
            if(alive){setStripe(client);if(!client)setFailed(true);}
        }).catch(()=>{clients.delete(details.publishableKey);if(alive)setFailed(true);});
        return()=>{alive=false};
    },[details.publishableKey]);
    const options=useMemo(()=>({clientSecret:details.clientSecret,onComplete}),[details.clientSecret,onComplete]);
    return <section className="rounded-xl border bg-white text-slate-900 p-4 grid gap-4" aria-labelledby="checkout-title">
        <div className="flex items-center justify-between flex-wrap gap-3">
            <div><h3 className="font-semibold text-xl" id="checkout-title">Secure checkout</h3><p className="text-sm text-slate-600">{details.publishableKey.startsWith("pk_live_")?"Recurring paid subscription. Card information is handled by Stripe.":"Test payment only. Card information is handled by Stripe."}</p></div>
            <button className="site-button site-button-outline" onClick={onCancel}>Back to plans</button>
        </div>
        {failed?<p role="alert" className="text-red-700">Stripe checkout could not load. Go back and retry.</p>:stripe?<EmbeddedCheckoutProvider stripe={stripe} options={options}><EmbeddedCheckout /></EmbeddedCheckoutProvider>:<p role="status">Loading secure checkout…</p>}
    </section>;
}
