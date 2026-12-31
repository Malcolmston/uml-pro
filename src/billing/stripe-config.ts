import {PLANS,type Plan} from "./plans";
type Env=Record<string,string|undefined>;
export type StripeConfig={key:string;publishableKey:string;webhookSecret:string;origin:string;prices:Record<number,string>;portalConfiguration?:string;live:boolean;environment:"production"|"development";checkoutEnabled:boolean};
export type StripeTestConfig=StripeConfig;
export function stripeConfig(env:Env):StripeConfig|null{
    const live=env.VERCEL_ENV==="production";
    if(live?env.STRIPE_LIVE_BILLING_ENABLED?.trim()!=="true":env.STRIPE_TEST_CHECKOUT_ENABLED?.trim()!=="true")return null;
    const mode=live?"live":"test";
    const key=env.STRIPE_SECRET_KEY?.trim(),publishableKey=env.PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim(),webhookSecret=env.STRIPE_WEBHOOK_SECRET?.trim(),origin=env.APP_ORIGIN?.trim();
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
    return {key,publishableKey,webhookSecret,origin,prices,portalConfiguration:portal&&/^bpc_[A-Za-z0-9_]+$/.test(portal)?portal:undefined,live,environment:live?"production":"development",checkoutEnabled:!live||env.STRIPE_LIVE_CHECKOUT_ENABLED?.trim()==="true"};
}
export function stripeTestConfig(env:Env):StripeConfig|null{return env.VERCEL_ENV==="production"?null:stripeConfig(env);}
export const priceIdFor=(config:StripeConfig,plan:Plan)=>config.prices[plan];
