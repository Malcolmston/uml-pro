import {describe,expect,test} from "bun:test";
import Stripe from "stripe";
import {stripeTestConfig,stripeConfig} from "./stripe-config";
import {canApplyGrant,paidEventInvoiceId,paidInvoiceGrant,riskEventCharge} from "./stripe-grants";
import {PLANS,changeQuote,CENT} from "./plans";

const env={
  VERCEL_ENV:"preview",APP_ORIGIN:"https://dev.umlpro.app",
  STRIPE_TEST_CHECKOUT_ENABLED:"true",STRIPE_SECRET_KEY:"rk_test_example",PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_test_example",
  STRIPE_WEBHOOK_SECRET:"whsec_example",STRIPE_PORTAL_CONFIGURATION:"bpc_example",
  ...Object.fromEntries(PLANS.filter(Boolean).map(n=>["STRIPE_PRICE_"+n,"price_"+n])),
};
const config=stripeTestConfig(env)!;
describe("Stripe checkout fail-closed",()=>{
  test("explicit dev-only sandbox key, configuration and distinct prices",()=>{
    expect(config).not.toBeNull();
    expect(config.portalConfiguration).toBe("bpc_example");
    expect(stripeTestConfig({...env,STRIPE_SECRET_KEY:"sk_test_example"})).not.toBeNull();
    expect(stripeTestConfig({...env,VERCEL_ENV:undefined,APP_ORIGIN:"http://localhost:3000"})).not.toBeNull();
  });
  test("all missing or unsafe configurations disable checkout",()=>{
    for(const invalid of [
      {STRIPE_TEST_CHECKOUT_ENABLED:undefined},{VERCEL_ENV:"production"},{STRIPE_SECRET_KEY:"sk_live_example"},
      {PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_live_example"},{PUBLIC_STRIPE_PUBLISHABLE_KEY:undefined},
      {STRIPE_WEBHOOK_SECRET:undefined},{APP_ORIGIN:"https://umlpro.app"},{APP_ORIGIN:"https://dev.umlpro.app/"},
      {APP_ORIGIN:"https://dev.umlpro.app.attacker.example"},{STRIPE_PRICE_1000:undefined},{STRIPE_PRICE_100:"price_20"},
    ])expect(stripeTestConfig({...env,...invalid})).toBeNull();
  });
  test("official Vercel managed publishable key works only in the matching mode",()=>{
    const managed={...env,PUBLIC_STRIPE_PUBLISHABLE_KEY:undefined,NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_test_managed"};
    expect(stripeTestConfig(managed)?.publishableKey).toBe("pk_test_managed");
    expect(stripeTestConfig({...managed,NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_live_managed"})).toBeNull();
    expect(stripeTestConfig({...env,NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_test_other"})).toBeNull();
    expect(stripeTestConfig({...env,NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:env.PUBLIC_STRIPE_PUBLISHABLE_KEY})).not.toBeNull();
  });
  test("portal configuration optional and invalid value ignored",()=>{
    expect(stripeTestConfig({...env,STRIPE_PORTAL_CONFIGURATION:"unknown"})?.portalConfiguration).toBeUndefined();
  });
});
const start=Math.floor(Date.UTC(2026,0,1)/1000),end=Math.floor(Date.UTC(2026,1,1)/1000);
const now=new Date(Date.UTC(2026,0,15));
function records(plan=20){
  const invoice={
    id:"in_example",livemode:false,status:"paid",billing_reason:"subscription_create",collection_method:"charge_automatically",
    currency:"usd",amount_remaining:0,amount_paid_off_stripe:0,post_payment_credit_notes_amount:0,
    amount_due:plan*100,amount_paid:plan*100,customer:"cus_example",
    parent:{subscription_details:{subscription:"sub_example"}},
    lines:{has_more:false,data:[{livemode:false,quantity:1,amount:plan*100,pricing:{price_details:{price:"price_"+plan}},
      parent:{type:"subscription_item_details",subscription_item_details:{proration:false,subscription:"sub_example"}},
      period:{start,end}}]},
  };
  const subscription={id:"sub_example",livemode:false,customer:"cus_example",status:"active",metadata:{uml_user:"account",umlpro_environment:"development"},
    items:{has_more:false,data:[{price:{id:"price_"+plan},quantity:1}]}};
  return {invoice,subscription};
}
const verified=(r=records())=>paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,config);
describe("canonical invoice paid credits",()=>{
  test("each exact monthly paid amount grants corresponding plan",()=>{
    for(const plan of PLANS.filter(Boolean)){
      const g=verified(records(plan))!;
      expect(g.plan).toBe(plan);
      expect(g.start).toEqual(new Date(start*1000));
      expect(g.end).toEqual(new Date(end*1000));
    }
  });
  test("reject incomplete, failed, unpaid, credited, prorated or mismatched invoices",()=>{
    const changes:((r:ReturnType<typeof records>)=>void)[]=[
      r=>{r.invoice.livemode=true},r=>{r.subscription.livemode=true},r=>{r.invoice.status="open"},
      r=>{r.invoice.billing_reason="subscription_update"},r=>{r.invoice.amount_paid=0},
      r=>{r.invoice.collection_method="send_invoice"},r=>{r.invoice.currency="eur"},
      r=>{r.invoice.amount_paid_off_stripe=2000},r=>{r.invoice.post_payment_credit_notes_amount=500},
      r=>{r.invoice.amount_remaining=1},r=>{r.invoice.amount_due=1900},r=>{r.invoice.customer="cus_other"},
      r=>{r.invoice.lines.has_more=true},r=>{r.invoice.lines.data[0]!.parent.subscription_item_details.proration=true},
      r=>{r.invoice.lines.data[0]!.period.end=start+86400},r=>{r.invoice.lines.data[0]!.amount=1},
      r=>{r.subscription.items.data[0]!.price.id="price_100"},r=>{r.subscription.items.data[0]!.quantity=2},
      r=>{r.subscription.metadata.umlpro_environment="production"},r=>{r.subscription.metadata.uml_user=""},
      r=>{r.subscription.status="incomplete"},r=>{r.subscription.status="canceled"},
    ];
    for(const mutate of changes){const r=records();mutate(r);expect(verified(r)).toBeNull();}
  });
  test("paid renewal must be current and non-overlapping, same owner, no replay",()=>{
    const g=verified()!,a={user_id:"account",stripe_customer:"cus_example",stripe_subscription:null,paid_start:null,paid_end:null};
    expect(canApplyGrant(a,g,now)).toBe(true);
    expect(canApplyGrant({...a,payment_review_required:true},g,now)).toBe(false);
    expect(canApplyGrant({...a,user_id:"wrong"},g,now)).toBe(false);
    expect(canApplyGrant({...a,stripe_customer:"cus_other"},g,now)).toBe(false);
    expect(canApplyGrant({...a,paid_start:g.start,paid_end:g.end},g,now)).toBe(false);
    expect(canApplyGrant({...a,paid_start:new Date(start*1000-86400000),paid_end:new Date(start*1000+1000)},g,now)).toBe(false);
    expect(canApplyGrant({...a,paid_start:new Date(start*1000-86400000),paid_end:g.start},g,now)).toBe(true);
    expect(canApplyGrant(a,g,new Date(start*1000-1000))).toBe(false);
    expect(canApplyGrant(a,g,g.end)).toBe(false);
  });
  test("valid webhook signature and event type required",async()=>{
    const stripe=new Stripe("sk_test_dummy");
    const payload=JSON.stringify({id:"evt_example",object:"event",livemode:false,type:"invoice.paid",data:{object:{id:"in_example"}}});
    const header=await stripe.webhooks.generateTestHeaderStringAsync({payload,secret:"whsec_test"});
    const event=await stripe.webhooks.constructEventAsync(payload,header,"whsec_test");
    expect(paidEventInvoiceId(event)).toBe("in_example");
    expect(paidEventInvoiceId({...event,livemode:true})).toBeNull();
    expect(paidEventInvoiceId({...event,account:"acct_foreign"})).toBeNull();
    expect(paidEventInvoiceId({...event,type:"checkout.session.completed"} as Stripe.Event)).toBeNull();
    expect(paidEventInvoiceId({...event,type:"invoice.payment_failed"} as Stripe.Event)).toBeNull();
    await expect(stripe.webhooks.constructEventAsync(payload+" ",header,"whsec_test")).rejects.toThrow();
  });
});

test("live checkout is independently gated; mismatched modes and hosts fail closed",()=>{
  const live={...env,VERCEL_ENV:"production",APP_ORIGIN:"https://www.umlpro.app",
    STRIPE_LIVE_BILLING_ENABLED:"true",STRIPE_AUTOMATIC_TAX:"true",STRIPE_TAX_CODE:"txcd_10103000",STRIPE_ACCOUNT_ID:"acct_example",STRIPE_SECRET_KEY:"rk_live_example",PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_live_example"};
  const prepared=stripeConfig(live)!;
  expect(prepared.live).toBe(true);
  expect(stripeConfig({...live,PUBLIC_STRIPE_PUBLISHABLE_KEY:undefined,NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_live_managed"})?.publishableKey).toBe("pk_live_managed");
  expect(stripeConfig({...live,NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_live_other"})).toBeNull();
  expect(prepared.checkoutEnabled).toBe(false);
  expect(stripeConfig({...live,STRIPE_LIVE_CHECKOUT_ENABLED:"true"})?.checkoutEnabled).toBe(false);
  expect(stripeConfig({...live,STRIPE_LIVE_CHECKOUT_ENABLED:"true",STRIPE_LIVE_TAX_VERIFIED:"true"})?.checkoutEnabled).toBe(true);
  expect(stripeConfig({...live,STRIPE_LIVE_CHECKOUT_ENABLED:"true",STRIPE_LIVE_TAX_VERIFIED:"true",STRIPE_PORTAL_CONFIGURATION:undefined})?.checkoutEnabled).toBe(false);
  expect(stripeConfig({...live,STRIPE_AUTOMATIC_TAX:"false"})).toBeNull();
  for(const wrong of [{STRIPE_LIVE_BILLING_ENABLED:"false"},{STRIPE_SECRET_KEY:"rk_test_example"},{PUBLIC_STRIPE_PUBLISHABLE_KEY:"pk_test_example"},{APP_ORIGIN:"https://dev.umlpro.app"}])expect(stripeConfig({...live,...wrong})).toBeNull();
  const r=records();r.invoice.livemode=true;r.invoice.lines.data[0]!.livemode=true;r.subscription.livemode=true;r.subscription.metadata.umlpro_environment="production";
  expect(paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,prepared)).toBeNull();
  Object.assign(r.invoice,{automatic_tax:{enabled:true,status:"complete",disabled_reason:null},subtotal:2000,total:2000,total_excluding_tax:1870,total_taxes:[{amount:130,tax_behavior:"inclusive"}],starting_balance:0,amount_overpaid:0,discounts:[],total_discount_amounts:[],total_pretax_credit_amounts:[]});
  Object.assign(r.invoice.lines.data[0]!,{discounts:[],taxes:[{amount:130,tax_behavior:"inclusive"}]});
  Object.assign(r.subscription,{automatic_tax:{enabled:true,disabled_reason:null}});
  Object.assign(r.subscription.items.data[0]!.price,{tax_behavior:"inclusive"});
  expect(paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,prepared)?.plan).toBe(20);
  Object.assign(r.invoice,{total_excluding_tax:2000});expect(paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,prepared)).toBeNull();
  Object.assign(r.invoice,{total_excluding_tax:1870,automatic_tax:{enabled:true,status:"failed",disabled_reason:null}});expect(paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,prepared)).toBeNull();
  Object.assign(r.invoice,{automatic_tax:{enabled:true,status:"complete",disabled_reason:null},total_taxes:[{amount:130,tax_behavior:"exclusive"}]});expect(paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,prepared)).toBeNull();
  expect(paidInvoiceGrant(r.invoice as unknown as Stripe.Invoice,r.subscription as unknown as Stripe.Subscription,config)).toBeNull();
});

test("only matching-mode direct Stripe risk events can request a review",()=>{
  const base={id:"evt_qa",object:"event",livemode:true,type:"charge.refunded",data:{object:{id:"ch_qa"}}} as unknown as Stripe.Event;
  expect(riskEventCharge(base,true)).toEqual({chargeId:"ch_qa",kind:"charge.refunded"});
  expect(riskEventCharge(base,false)).toBeNull();
  expect(riskEventCharge({...base,account:"acct_foreign"},true)).toBeNull();
  expect(riskEventCharge({...base,type:"charge.dispute.created",data:{object:{charge:"ch_qa"}}} as unknown as Stripe.Event,true)?.chargeId).toBe("ch_qa");
  expect(riskEventCharge({...base,type:"invoice.paid"} as Stripe.Event,true)).toBeNull();
});

test("only the pending upgrade and its exact one-use discount can grant credits",()=>{
    const {invoice,subscription}=records(100);
    const change={...changeQuote(20,100,new Date(end*1000).toISOString(),null,1265*CENT),
        id:"intent",subscription:subscription.id,coupon:"expected",created:1};
    const taxConfig={...config,automaticTax:true};
    const paid=Object.assign(invoice,{
        billing_reason:"subscription_update",amount_due:8735,amount_paid:8735,subtotal:10000,total:8735,
        automatic_tax:{enabled:true,status:"complete",disabled_reason:null},amount_overpaid:0,starting_balance:0,
        total_excluding_tax:8241,total_taxes:[{tax_behavior:"inclusive",amount:494}],
        discounts:[{id:"di",source:{coupon:"expected"}}],
        total_discount_amounts:[{discount:"di",amount:1265}],
        total_pretax_credit_amounts:[{type:"discount",discount:"di",amount:1265}],
    }) as unknown as Stripe.Invoice;
    Object.assign(invoice.parent.subscription_details,{metadata:{uml_change:change.id}});
    Object.assign(invoice.lines.data[0]!,{discounts:[]});
    Object.assign(subscription,{automatic_tax:{enabled:true}});
    Object.assign(subscription.items.data[0]!.price,{tax_behavior:"inclusive"});
    const sub=subscription as unknown as Stripe.Subscription;
    expect(paidInvoiceGrant(paid,sub,taxConfig,change)?.plan).toBe(100);
    expect(paidInvoiceGrant(paid,sub,taxConfig)).toBeNull();
    for(const altered of [{id:"other"},{subscription:"other"},{coupon:"other"},{credit:1266*CENT},{credit:1}]){
        expect(paidInvoiceGrant(paid,sub,taxConfig,{...change,...altered})).toBeNull();
    }
    for(const altered of [{amount_paid:8734},{amount_due:10000},{total_excluding_tax:8735},{discounts:[]},
        {billing_reason:"subscription_cycle"},{total_discount_amounts:[{discount:"other",amount:1265}]}]){
        expect(paidInvoiceGrant({...paid,...altered} as Stripe.Invoice,sub,taxConfig,change)).toBeNull();
    }
});
