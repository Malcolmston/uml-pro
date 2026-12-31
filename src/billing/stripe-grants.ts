import type Stripe from "stripe";
import {PLANS,type Plan} from "./plans";
import type {StripeTestConfig} from "./stripe-config";

export const stringId=(id:string|{id:string}|null|undefined)=>typeof id==="string"?id:id?.id;
export type PaidGrant={invoiceId:string;customer:string;subscription:string;userId:string;plan:Plan;start:Date;end:Date};
export type GrantAccount={user_id:string;stripe_customer:string|null;stripe_subscription:string|null;paid_start:Date|null;paid_end:Date|null};
/** Only one full, actually paid recurring plan cycle can grant allowance. */
export function paidInvoiceGrant(invoice:Stripe.Invoice,subscription:Stripe.Subscription,config:StripeTestConfig):PaidGrant|null{
    const customer=stringId(invoice.customer),subscriptionId=stringId(invoice.parent?.subscription_details?.subscription);
    if(invoice.livemode!==config.live||subscription.livemode!==config.live||invoice.status!=="paid"||
        !["subscription_create","subscription_cycle"].includes(invoice.billing_reason??"")||
        invoice.collection_method!=="charge_automatically"||invoice.currency!=="usd"||
        invoice.amount_remaining!==0||(invoice.amount_paid_off_stripe??0)!==0||
        invoice.post_payment_credit_notes_amount!==0||
        !customer||!subscriptionId||subscriptionId!==subscription.id||stringId(subscription.customer)!==customer||
        subscription.metadata.umlpro_environment!==config.environment||!subscription.metadata.uml_user||
        !["active","past_due"].includes(subscription.status))return null;
    const line=invoice.lines.data.length===1&&!invoice.lines.has_more?invoice.lines.data[0]:undefined;
    const price=stringId(line?.pricing?.price_details?.price);
    const plan=PLANS.find(p=>p!==0&&config.prices[p]===price);
    if(!line||line.livemode!==config.live||!plan||line.quantity!==1||line.amount!==plan*100||
        invoice.amount_paid!==plan*100||invoice.amount_due!==plan*100||
        line.parent?.type!=="subscription_item_details"||line.parent.subscription_item_details?.proration!==false||
        line.parent.subscription_item_details.subscription!==subscriptionId||
        subscription.items.has_more||subscription.items.data.length!==1||
        subscription.items.data[0]?.price.id!==price||subscription.items.data[0]?.quantity!==1)return null;
    const {start,end}=line.period;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||(end-start)<27*86400||(end-start)>32*86400)return null;
    return {invoiceId:invoice.id,customer,subscription:subscriptionId,userId:subscription.metadata.uml_user,plan,start:new Date(start*1000),end:new Date(end*1000)};
}
/** Reject out-of-order, overlapping, cross-account and duplicate cycle grants. */
export function canApplyGrant(account:GrantAccount,grant:PaidGrant,now=new Date()):boolean{
    return account.user_id===grant.userId&&account.stripe_customer===grant.customer&&grant.start<=now&&grant.end>now&&
        (!account.paid_start||new Date(account.paid_start)<grant.start)&&(!account.paid_end||new Date(account.paid_end)<=grant.start);
}
export function paidEventInvoiceId(event:Stripe.Event,live=false):string|null{
    return event.livemode===live&&!event.account&&event.type==="invoice.paid"&&event.data.object.id.startsWith("in_")?event.data.object.id:null;
}
