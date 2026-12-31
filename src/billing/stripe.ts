import Stripe from "stripe";
import {PLANS,isPlan,type Plan} from "./plans";
import {accountRow,transaction} from "./store";
const secret=process.env.STRIPE_SECRET_KEY;
const hookSecret=process.env.STRIPE_WEBHOOK_SECRET;
// Live checkout deliberately disabled until payment/refund lifecycle is validated.
const stripe=secret?.startsWith("sk_test_")?new Stripe(secret):null;
const origin=process.env.APP_ORIGIN?.trim();
const priceFor=(p:Plan)=>process.env["STRIPE_PRICE_"+p];
export const checkoutEnabled=!!(stripe&&hookSecret&&origin&&URL.canParse(origin)&&PLANS.filter(Boolean).every(p=>priceFor(p)));
const stringId=(id:string|{id:string}|null|undefined)=>typeof id==="string"?id:id?.id;
export async function checkout(id:string,plan:Plan){
    if(!checkoutEnabled||!stripe||!plan)throw new Error("Test checkout is not configured");
    const priceId=priceFor(plan)!;
    const price=await stripe.prices.retrieve(priceId);
    if(!price.active||price.livemode||price.currency!=="usd"||price.unit_amount!==plan*100||price.recurring?.interval!=="month"||price.recurring.interval_count!==1||price.recurring.usage_type!=="licensed")throw new Error("Invalid plan price");
    return transaction(async db=>{
        const a=await accountRow(db,id);
        if(a.stripe_subscription){
            const sub=await stripe!.subscriptions.retrieve(a.stripe_subscription);
            if(!["canceled","incomplete_expired"].includes(sub.status))throw new Error("Manage your existing subscription first");
        }
        const customer=a.stripe_customer??(await stripe!.customers.create({metadata:{uml_user:id}},{idempotencyKey:"uml-customer-"+id})).id;
        await db.query("UPDATE uml_billing_account SET stripe_customer=$2 WHERE user_id=$1",[id,customer]);
        if(a.checkout_id){
            const previous=await stripe!.checkout.sessions.retrieve(a.checkout_id);
            if(previous.status==="open"){
                if(previous.metadata?.plan===String(plan)&&previous.url)return previous.url;
                await stripe!.checkout.sessions.expire(previous.id);
            }
            if(previous.status==="complete"&&!a.stripe_subscription)throw new Error("Payment is processing");
        }
        const session=await stripe!.checkout.sessions.create({
            mode:"subscription",customer,client_reference_id:id,
            line_items:[{price:priceId,quantity:1}],metadata:{plan:String(plan)},
            success_url:origin+"/dashboard?billing=success",cancel_url:origin+"/dashboard?billing=cancel",
        });
        await db.query("UPDATE uml_billing_account SET checkout_id=$2 WHERE user_id=$1",[id,session.id]);
        if(!session.url)throw new Error("Checkout unavailable");
        return session.url;
    });
}
export async function portal(id:string){
    if(!checkoutEnabled||!stripe)throw new Error("Portal unavailable");
    return transaction(async db=>{
        const a=await accountRow(db,id);
        if(!a.stripe_customer)throw new Error("No billing account");
        return (await stripe!.billingPortal.sessions.create({customer:a.stripe_customer,return_url:origin+"/dashboard"})).url;
    });
}
export async function webhook(req:Request){
    if(!stripe||!hookSecret||!checkoutEnabled)return new Response("Unavailable",{status:503});
    const signature=req.headers.get("stripe-signature");
    if(!signature)return new Response("Missing signature",{status:400});
    let event:Stripe.Event;
    try{event=await stripe.webhooks.constructEventAsync(await req.text(),signature,hookSecret);}
    catch{return new Response("Invalid signature",{status:400});}
    if(event.livemode)return new Response("Live events disabled",{status:400});
    if(event.type==="invoice.paid"){
        const invoice=event.data.object;
        const customer=stringId(invoice.customer),subscription=stringId(invoice.parent?.subscription_details?.subscription);
        if(!customer||!subscription||invoice.currency!=="usd"||invoice.status!=="paid")return new Response("Ignored");
        const line=invoice.lines.data.length===1&&!invoice.lines.has_more?invoice.lines.data[0]:undefined;
        const price=stringId(line?.pricing?.price_details?.price);
        const plan=PLANS.find(p=>p!==0&&priceFor(p)===price);
        if(!line||!plan||line.quantity!==1||line.amount!==plan*100||invoice.amount_paid<plan*100||line.period.end<=line.period.start)return new Response("Ignored");
        await transaction(async db=>{
            const a=(await db.query("SELECT * FROM uml_billing_account WHERE stripe_customer=$1 FOR UPDATE",[customer])).rows[0];
            if(!a)return;
            const start=new Date(line.period.start*1000),end=new Date(line.period.end*1000);
            if(a.paid_start&&new Date(a.paid_start)>=start)return; // replay/older invoice
            if(a.stripe_subscription&&a.stripe_subscription!==subscription&&a.paid_end&&new Date(a.paid_end)>start)return;
            await db.query("UPDATE uml_billing_account SET stripe_subscription=$2,plan=$3,paid_start=$4,paid_end=$5 WHERE user_id=$1",[a.user_id,subscription,plan,start,end]);
        });
    }
    return new Response("OK");
}
