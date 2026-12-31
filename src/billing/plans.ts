export const MICROS = 1_000_000;
export const PLANS = [0,20,100,200,500,1000] as const;
export type Plan = typeof PLANS[number];
export const isPlan = (value:unknown): value is Plan => PLANS.some(p=>p===value);
export const allowance = (plan:Plan) => (plan || 1)*MICROS;
export const freePeriod = (date = new Date()) => {
    const start = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1));
    const end = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1));
    return {key:"free:"+start.toISOString(),end:end.toISOString()};
};
export const usd = (micros:number) => (micros/MICROS).toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2});
export type ModelOption = {id:string;name:string;input:number;output:number;cacheWrite:number};
export type BillingStatus = {plan:Plan;allowance:number;remaining:number;reserved:number;renews:string;checkout:boolean;paymentReviewRequired?:boolean;paymentAttention?:boolean;checkoutMode?:"test"|"live";portal?:boolean;models:ModelOption[]};
