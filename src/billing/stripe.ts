import Stripe from "stripe";
import type {Plan} from "./plans";
import {accountRow,transaction} from "./store";
import {priceIdFor,stripeConfig} from "./stripe-config";
import {canApplyGrant,paidEventInvoiceId,paidInvoiceGrant,stringId,riskEventCharge} from "./stripe-grants";

const config=stripeConfig(process.env);
const stripe=config?new Stripe(config.key,{timeout:10_000,maxNetworkRetries:1}):null;
export const checkoutMode=config?.live?"live":"test";
export const checkoutEnabled=!!(stripe&&config?.checkoutEnabled);
export const portalEnabled=!!(stripe&&config?.portalConfiguration);
export async function checkout(id:string,plan:Plan){
    if(!config?.checkoutEnabled||!stripe||!plan)throw new Error("Checkout is not configured");
    const priceId=priceIdFor(config,plan);
    if(!priceId)throw new Error("Invalid plan");
    const price=await stripe.prices.retrieve(priceId,{expand:["product"]});
    if(!price.active||price.livemode!==config.live||price.currency!=="usd"||price.unit_amount!==plan*100||price.recurring?.interval!=="month"||price.recurring.interval_count!==1||price.recurring.usage_type!=="licensed")throw new Error("Invalid plan price");
    if(config.automaticTax&&(price.tax_behavior!=="inclusive"||typeof price.product==="string"||price.product.deleted||price.product.tax_code!==config.taxCode))throw new Error("Unexpected tax treatment");
    if(config.accountId&&(await stripe.accounts.retrieveCurrent()).id!==config.accountId)throw new Error("Stripe account mismatch");
    return transaction(async db=>{
        const a=await accountRow(db,id);
        if(a.payment_review_required)throw new Error("Billing requires review");
        if(a.paid_end&&new Date(a.paid_end)>new Date())throw new Error("A paid cycle is already active");
        if(a.stripe_subscription){
            const sub=await stripe!.subscriptions.retrieve(a.stripe_subscription);
            if(sub.livemode!==config.live||!["canceled","incomplete_expired"].includes(sub.status))throw new Error("Manage your existing subscription first");
        }
        const customer=a.stripe_customer??(await stripe!.customers.create({metadata:{uml_user:id,umlpro_environment:config.environment}},{idempotencyKey:"uml-"+config.environment+"-customer-"+id})).id;
        await db.query("UPDATE uml_billing_account SET stripe_customer=$2 WHERE user_id=$1",[id,customer]);
        if(a.checkout_id){
            const previous=await stripe!.checkout.sessions.retrieve(a.checkout_id);
            if(previous.livemode!==config.live||stringId(previous.customer)!==customer)throw new Error("Invalid checkout ownership");
            if(previous.status==="open"){
                if(previous.metadata?.plan===String(plan)&&previous.ui_mode==="embedded_page"&&previous.automatic_tax.enabled===config.automaticTax&&previous.client_secret)return {clientSecret:previous.client_secret,publishableKey:config.publishableKey};
                await stripe!.checkout.sessions.expire(previous.id);
            }
            if(previous.status==="complete"&&!a.stripe_subscription){
                const subId=stringId(previous.subscription);
                if(!subId)throw new Error("Payment is processing");
                const pending=await stripe!.subscriptions.retrieve(subId);
                if(pending.livemode!==config.live||stringId(pending.customer)!==customer||!["canceled","incomplete_expired"].includes(pending.status))throw new Error("Payment is processing");
            }
        }
        const session=await stripe!.checkout.sessions.create({
            mode:"subscription",ui_mode:"embedded_page",integration_identifier:"umlpro-embedded-qjvdwmsa",...(config.automaticTax?{automatic_tax:{enabled:true},billing_address_collection:"required" as const,customer_update:{address:"auto" as const}}:{}),allowed_payment_method_types:["card"],redirect_on_completion:"never",adaptive_pricing:{enabled:false},customer,client_reference_id:id,
            line_items:[{price:priceId,quantity:1}],metadata:{plan:String(plan),umlpro_environment:config.environment},
            subscription_data:{metadata:{uml_user:id,umlpro_environment:config.environment}},
        },{idempotencyKey:"uml-"+config.environment+"-embedded-checkout-"+id+"-"+plan+"-"+(a.checkout_id??"initial")});
        if(session.livemode!==config.live||session.ui_mode!=="embedded_page"||!session.client_secret)throw new Error("Checkout unavailable");
        await db.query("UPDATE uml_billing_account SET checkout_id=$2 WHERE user_id=$1",[id,session.id]);
        return {clientSecret:session.client_secret,publishableKey:config.publishableKey};
    });
}
export async function portal(id:string){
    if(!portalEnabled||!config?.portalConfiguration||!stripe)throw new Error("Portal unavailable");
    const portal=await stripe.billingPortal.configurations.retrieve(config.portalConfiguration);
    if(portal.livemode!==config.live||!portal.active||portal.features.subscription_update.enabled||
        !portal.features.subscription_cancel.enabled||portal.features.subscription_cancel.mode!=="at_period_end")throw new Error("Unsafe portal configuration");
    return transaction(async db=>{
        const a=await accountRow(db,id);
        if(!a.stripe_customer)throw new Error("No billing account");
        return (await stripe!.billingPortal.sessions.create({customer:a.stripe_customer,configuration:portal.id,return_url:config.origin+"/account#billing"})).url;
    });
}
async function boundedBody(req:Request):Promise<string>{
    const max=1_000_000;
    if(Number(req.headers.get("content-length"))>max||!req.body)throw new Error("Invalid length");
    const reader=req.body.getReader();
    let length=0;const chunks:Uint8Array[]=[];
    try{
        for(;;){
            const {done,value}=await reader.read();
            if(done)break;
            length+=value.length;
            if(length>max){await reader.cancel();throw new Error("Invalid length");}
            chunks.push(value);
        }
    }finally{reader.releaseLock();}
    const body=new Uint8Array(length);
    let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
    return new TextDecoder().decode(body);
}
async function poolPaymentAttention(customer:string,userId:string,sub:string){
    await transaction(async db=>{
        // Do not overwrite an existing unrelated or newer subscription.
        await db.query("UPDATE uml_billing_account SET payment_attention=true WHERE stripe_customer=$1 AND user_id=$2 AND (stripe_subscription=$3 OR stripe_subscription IS NULL)",[customer,userId,sub]);
    });
}
export async function webhook(req:Request){
    if(!stripe||!config)return new Response("Unavailable",{status:503});
    const signature=req.headers.get("stripe-signature");
    if(!signature)return new Response("Missing signature",{status:400});
    let event:Stripe.Event;
    try{event=await stripe.webhooks.constructEventAsync(await boundedBody(req),signature,config.webhookSecret);}
    catch{return new Response("Invalid signature or body",{status:400});}
    if(event.livemode!==config.live||event.account)return new Response("Wrong Stripe environment",{status:400});
    const risk=riskEventCharge(event,config.live);
    try{
        if(risk){
            const charge=await stripe.charges.retrieve(risk.chargeId);
            const customer=stringId(charge.customer);
            if(charge.livemode!==config.live||!customer)return new Response("Ignored");
            if(risk.kind==="charge.refunded"&&charge.amount_refunded<=0)return new Response("Ignored");
            await transaction(async db=>{
                const a=(await db.query("SELECT user_id FROM uml_billing_account WHERE stripe_customer=$1 FOR UPDATE",[customer])).rows[0];
                if(!a)return;
                await db.query("INSERT INTO uml_billing_risk_event(event_id,user_id,event_type,charge_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",[event.id,a.user_id,risk.kind,charge.id]);
                await db.query("UPDATE uml_billing_account SET payment_review_required=true WHERE user_id=$1",[a.user_id]);
            });
            return new Response("OK");
        }
        if(event.type==="invoice.payment_failed"){
            const invoice=await stripe.invoices.retrieve(event.data.object.id);
            const customer=stringId(invoice.customer),sub=stringId(invoice.parent?.subscription_details?.subscription);
            if(customer&&sub&&invoice.livemode===config.live&&invoice.status==="open"){
                const subscription=await stripe.subscriptions.retrieve(sub);
                if(subscription.livemode===config.live&&stringId(subscription.customer)===customer&&subscription.metadata.umlpro_environment===config.environment&&subscription.metadata.uml_user){
                    await poolPaymentAttention(customer,subscription.metadata.uml_user,sub);
                }
            }
            return new Response("OK");
        }
    }catch{console.error("Stripe billing event verification failed");return new Response("Retry later",{status:503});}
    const invoiceId=paidEventInvoiceId(event,config.live);
    if(!invoiceId)return new Response("Ignored");
    try{
        // Retrieve current canonical records with SDK's pinned API version. A CLI listener may
        // forward a different event API version, or the invoice may have changed after emission.
        const invoice=await stripe.invoices.retrieve(invoiceId);
        const subscriptionId=stringId(invoice.parent?.subscription_details?.subscription);
        if(!subscriptionId)return new Response("Ignored");
        const subscription=await stripe.subscriptions.retrieve(subscriptionId);
        const grant=paidInvoiceGrant(invoice,subscription,config);
        if(!grant)return new Response("Ignored");
        await transaction(async db=>{
            const a=(await db.query("SELECT * FROM uml_billing_account WHERE stripe_customer=$1 FOR UPDATE",[grant.customer])).rows[0];
            if(!a||!canApplyGrant(a,grant))return;
            const inserted=await db.query("INSERT INTO uml_billing_paid_invoice(invoice_id,event_id,user_id,subscription,plan,period_start,period_end) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING invoice_id",[grant.invoiceId,event.id,a.user_id,grant.subscription,grant.plan,grant.start,grant.end]);
            if(!inserted.rowCount)return;
            await db.query("UPDATE uml_billing_account SET stripe_subscription=$2,plan=$3,paid_start=$4,paid_end=$5,payment_attention=false WHERE user_id=$1",[a.user_id,grant.subscription,grant.plan,grant.start,grant.end]);
        });
    }catch{console.error("Stripe invoice verification or grant failed");return new Response("Retry later",{status:503});}
    return new Response("OK");
}
