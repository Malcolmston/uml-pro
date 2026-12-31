import {PLANS,type Plan} from "./plans";
type Env=Record<string,string|undefined>;
export type StripeConfig={key:string;publishableKey:string;webhookSecret:string;origin:string;prices:Record<number,string>;portalConfiguration?:string;live:boolean;environment:"production"|"development";checkoutEnabled:boolean;automaticTax:boolean;taxCode?:string;accountId?:string};
export type StripeTestConfig=StripeConfig;
export function stripeConfig(env:Env):StripeConfig|null{
    const live=env.VERCEL_ENV==="production";
    if(live?env.STRIPE_LIVE_BILLING_ENABLED?.trim()!=="true":env.STRIPE_TEST_CHECKOUT_ENABLED?.trim()!=="true")return null;
    const mode=live?"live":"test";
    // Vercel's official Stripe integration provides NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.
    // Permit the managed name without weakening mode checks or accepting conflicting keys.
    const localPublishableKey=env.PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim(),managedPublishableKey=env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
    if(localPublishableKey&&managedPublishableKey&&localPublishableKey!==managedPublishableKey)return null;
    const key=env.STRIPE_SECRET_KEY?.trim(),publishableKey=localPublishableKey||managedPublishableKey,webhookSecret=env.STRIPE_WEBHOOK_SECRET?.trim(),origin=env.APP_ORIGIN?.trim();
    if(!key||!new RegExp("^[sr]k_"+mode+"_[A-Za-z0-9_]+$").test(key)||!publishableKey||!new RegExp("^pk_"+mode+"_[A-Za-z0-9_]+$").test(publishableKey)||!webhookSecret||!/^whsec_[A-Za-z0-9_]+$/.test(webhookSecret)||!origin)return null;
    try{
        const url=new URL(origin);
        if(url.origin!==origin||!(live?url.origin==="https://www.umlpro.app":url.origin==="https://dev.umlpro.app"||
            (!env.VERCEL_ENV&&url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname))))return null;
    }catch{return null;}
    const prices:Record<number,string>={};
    for(const p of PLANS){
        if(!p)continue;
        const id=env["STRIPE_PRICE_"+p]?.trim();
        if(!id||!/^price_[A-Za-z0-9_]+$/.test(id)||Object.values(prices).includes(id))return null;
        prices[p]=id;
    }
    const portal=env.STRIPE_PORTAL_CONFIGURATION?.trim();
    const portalConfiguration=portal&&/^bpc_[A-Za-z0-9_]+$/.test(portal)?portal:undefined;
    const automaticTax=env.STRIPE_AUTOMATIC_TAX?.trim()==="true";
    const taxCode=env.STRIPE_TAX_CODE?.trim(),accountId=env.STRIPE_ACCOUNT_ID?.trim();
    if(automaticTax&&(!taxCode||!/^txcd_[0-9]+$/.test(taxCode)))return null;
    if(live&&(!automaticTax||!accountId||!/^acct_[A-Za-z0-9]+$/.test(accountId)))return null;
    return {key,publishableKey,webhookSecret,origin,prices,portalConfiguration,live,environment:live?"production":"development",automaticTax,taxCode,accountId,checkoutEnabled:!live||!!portalConfiguration&&env.STRIPE_LIVE_TAX_VERIFIED?.trim()==="true"&&env.STRIPE_LIVE_CHECKOUT_ENABLED?.trim()==="true"};
}
export function stripeTestConfig(env:Env):StripeConfig|null{return env.VERCEL_ENV==="production"?null:stripeConfig(env);}
export const priceIdFor=(config:StripeConfig,plan:Plan)=>config.prices[plan];
