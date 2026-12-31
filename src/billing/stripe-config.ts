import {PLANS,type Plan} from "./plans";

type Env=Record<string,string|undefined>;
export type StripeTestConfig={key:string;publishableKey:string;webhookSecret:string;origin:string;prices:Record<number,string>;portalConfiguration?:string};
export function stripeTestConfig(env:Env):StripeTestConfig|null{
    // Explicit temporary/sandbox opt-in. Never use Stripe keys in the production deployment.
    if(env.STRIPE_TEST_CHECKOUT_ENABLED?.trim()!=="true"||env.VERCEL_ENV==="production")return null;
    const key=env.STRIPE_SECRET_KEY?.trim(),publishableKey=env.PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim(),webhookSecret=env.STRIPE_WEBHOOK_SECRET?.trim(),origin=env.APP_ORIGIN?.trim();
    if(!key||!/^([sr]k_test_)[A-Za-z0-9_]+$/.test(key)||!publishableKey||!/^pk_test_[A-Za-z0-9_]+$/.test(publishableKey)||!webhookSecret||!/^whsec_[A-Za-z0-9_]+$/.test(webhookSecret)||!origin)return null;
    try{
        const url=new URL(origin);
        if(url.origin!==origin||!(url.origin==="https://dev.umlpro.app"||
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
    return {key,publishableKey,webhookSecret,origin,prices,portalConfiguration:portal&&/^bpc_[A-Za-z0-9_]+$/.test(portal)?portal:undefined};
}
export const priceIdFor=(config:StripeTestConfig,plan:Plan)=>config.prices[plan];
