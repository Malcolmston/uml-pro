import {storageLimits,formatBytes,type WorkspaceUsage} from "@/projects/limits";
import {storageUsage} from "@/projects/client";
import {StorageMeter} from "./StorageMeter";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmbeddedCheckoutPanel, type CheckoutDetails } from "./EmbeddedCheckoutPanel";
import { allowance, changeQuote, PLANS, usd, type BillingStatus, type Plan, type ChangeQuote } from "@/billing/plans";
import "./plans.css";
import { accountPlan } from "../observability/interaction";

const dollars = (n: Plan) => "$" + n.toLocaleString("en-US");
const tier = (n: Plan) => (n === 0 ? "Free" : n === 20 ? "Plus" : "Pro");
const name = (n: Plan) => tier(n) + (n > 20 ? " " + dollars(n) : "");
const date = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const proOptions = PLANS.filter((n) => n >= 100);

function PlanIcon({ plan }: { plan: Plan }) {
    return (
        <svg
            viewBox="0 0 32 32"
            width="28"
            height="28"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            aria-hidden
        >
            {plan === 0 ? (
                <>
                    <rect x="4" y="5" width="24" height="22" rx="4" />
                    <path d="M4 13h24M9 18h11M9 22h7" />
                </>
            ) : plan === 20 ? (
                <>
                    <rect x="10" y="3" width="12" height="8" rx="2" />
                    <rect x="2" y="21" width="11" height="8" rx="2" />
                    <rect x="19" y="21" width="11" height="8" rx="2" />
                    <path d="M16 11v5H7v5m9-5h9v5" />
                </>
            ) : (
                <path d="m16 2 14 7-14 7L2 9zM2 16l14 7 14-7M2 23l14 7 14-7" />
            )}
        </svg>
    );
}
type CardsProps = { initial?: Plan; billing?: BillingStatus; onChoose?: (plan: Plan) => void; pending?: boolean };
export function PricingCards({ billing, onChoose, pending, initial }: CardsProps) {
    const [selected, setSelected] = useState<Plan>();
    const pro = selected ?? initial ?? (billing?.plan && billing.plan >= 100 ? billing.plan : 100);
    return (
        <div className="plan-grid">
            {([0, 20, pro] as Plan[]).map((plan) => {
                const active = billing?.plan === plan;
                const scheduled = plan === billing?.scheduled;
                const action = active
                    ? "Current plan"
                    : scheduled
                      ? "Scheduled"
                      : !plan
                        ? "Switch to Free ↗"
                        : !billing?.checkout
                          ? "Checkout unavailable"
                          : !billing.plan
                            ? "Get " + tier(plan)
                            : plan > billing.plan
                              ? "Upgrade to " + dollars(plan)
                              : "Switch to " + dollars(plan);
                const perks =
                    plan === 0
                        ? [
                              "Visual UML editor",
                              "Source import and code generation",
                              "Public gallery and link sharing",
                              "Economy AI models",
                          ]
                        : plan === 20
                          ? [
                                "Everything in Free",
                                "All supported AI models",
                                "Ask about your classes and code",
                                "Review diagram relationships",
                            ]
                          : [
                                "Everything in Plus",
                                String(plan / 20) + "× the monthly credits of Plus",
                                "Choose your monthly budget",
                                "Switch levels as usage changes",
                            ];
                return (
                    <article className={"plan-option" + (plan === 20 ? " plan-plus" : "")} key={tier(plan)}>
                        <div className="plan-title">
                            <PlanIcon plan={plan} />
                            <h3>{tier(plan)}</h3>
                            {plan === 20 && <span>Recommended</span>}
                        </div>
                        <p>
                            {plan === 0
                                ? "Explore your first diagrams."
                                : plan === 20
                                  ? "For regular design work."
                                  : "For frequent AI use."}
                        </p>
                        <div className="plan-price">
                            <strong>{dollars(plan)}</strong>
                            <span>
                                USD
                                <br />
                                per month
                            </span>
                        </div>
                        <div className="plan-level">
                            {plan >= 100 ? (
                                <div className="plan-switch" role="group" aria-label="Pro monthly price">
                                    {proOptions.map((n) => (
                                        <button
                                            key={n}
                                            data-action="choose plan"
                                            type="button"
                                            disabled={pending}
                                            aria-pressed={plan === n}
                                            onClick={() => setSelected(n)}
                                        >
                                            {dollars(n)}
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <span>{plan ? "Monthly subscription" : "No card required"}</span>
                            )}
                        </div>
                        {onChoose ? (
                            <button
                                type="button"
                                className="plan-action"
                                data-action={plan ? "choose plan" : "manage subscription"}
                                onClick={() => onChoose(plan)}
                                disabled={
                                    pending ||
                                    active ||
                                    scheduled ||
                                    !!billing?.paymentReviewRequired ||
                                    (!plan
                                        ? !billing?.portal
                                        : !billing?.checkout || !!billing?.changing || !!billing?.paymentAttention)
                                }
                            >
                                {action}
                            </button>
                        ) : (
                            <a className="plan-action" href={plan ? "/account?plan=" + plan + "#billing" : "/signup"}>
                                {plan ? "Explore " + name(plan) : "Get started"}
                            </a>
                        )}
                        <ul>
                            <li>
                                <b>{usd(allowance(plan)).replace(".00", "")} in monthly AI credits</b>
                            </li>
                            <li>{formatBytes(storageLimits[plan])} cloud storage</li>
                            <li>{plan?"Unlimited private projects":"5 private projects"}</li>
                            {perks.map((item) => (
                                <li key={item}>{item}</li>
                            ))}
                        </ul>
                    </article>
                );
            })}
        </div>
    );
}

async function billingRequest(body?: object) {
    const response = await fetch(
        "/api/billing",
        body
            ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
            : { cache: "no-store" },
    );
    const payload = await response.json();
    if (!response.ok) throw Error(payload.error || "Could not load billing. Try again.");
    return payload;
}
function PlanReview({
    quote: q,
    busy,
    back,
    confirm,
}: {
    quote: ChangeQuote;
    busy: boolean;
    back: () => void;
    confirm: () => void;
}) {
    const upgrade = q.target > q.from,
        undo = q.from === q.target;
    return (
        <section className="plan-review">
            <button type="button" className="plan-back" disabled={busy} onClick={back}>
                ← Back to plans
            </button>
            <div className="plan-title">
                <PlanIcon plan={q.target} />
                <h2>
                    {undo ? "Keep " : "Switch to "}
                    {name(q.target)}
                </h2>
            </div>
            <dl>
                <div>
                    <dt>Current plan</dt>
                    <dd>
                        {name(q.from)} · {dollars(q.from)}/mo
                    </dd>
                </div>
                <div>
                    <dt>{upgrade ? "New monthly plan" : "Renewal on " + date(q.renews)}</dt>
                    <dd>{dollars(q.target)}/mo</dd>
                </div>
                {upgrade ? (
                    <div>
                        <dt>Unused paid credits</dt>
                        <dd>−{usd(q.credit)}</dd>
                    </div>
                ) : (
                    !undo && (
                        <div>
                            <dt>Unused credits now</dt>
                            <dd>{usd(q.carry)}</dd>
                        </div>
                    )
                )}
                <div>
                    <dt>Due today, tax included</dt>
                    <dd>{usd(q.due)}</dd>
                </div>
            </dl>
            <p>
                {upgrade
                    ? "A new month starts today with " +
                      usd(allowance(q.target) + q.carry) +
                      " in AI credits. Your saved payment method will be charged " +
                      usd(q.due) +
                      " today, then " +
                      dollars(q.target) +
                      " each month until canceled."
                    : undo
                      ? "Your scheduled downgrade will be canceled. Your current plan will renew as usual."
                      : "Keep your current plan until " +
                        date(q.renews) +
                        ". Any paid credits left then will be added to your new " +
                        dollars(q.target) +
                        " credit allowance for that month."}
            </p>
            {upgrade && q.carry > 0 && (
                <p>Any credit that cannot be applied to the payment stays in your AI balance.</p>
            )}
            <button type="button" className="plan-action" disabled={busy} onClick={confirm}>
                {busy
                    ? "Processing…"
                    : upgrade
                      ? q.due
                          ? "Pay " + usd(q.due) + " and upgrade"
                          : "Apply credits and upgrade"
                      : undo
                        ? "Keep current plan"
                        : "Schedule downgrade"}
            </button>
        </section>
    );
}
export function BillingPanel() {
    const [billing, setBilling] = useState<BillingStatus>();
    useEffect(() => { if (billing) accountPlan(billing.plan); }, [billing?.plan]);
    const [usage,setUsage]=useState<WorkspaceUsage>();
    useEffect(()=>{
        let active=true;
        if(billing)storageUsage().then(u=>{if(active)setUsage(u)}).catch(()=>{});
        return ()=>{active=false;};
    },[billing?.plan]);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [details, setDetails] = useState<CheckoutDetails>();
    const [review, setReview] = useState<ChangeQuote>();
    const [notice, setNotice] = useState("");
    const [waiting, setWaiting] = useState<Plan>();
    const panel = useRef<HTMLElement>(null);
    const refresh = useCallback(async () => {
        const b: BillingStatus = await billingRequest();
        setBilling(b);
        return b;
    }, []);
    useEffect(() => {
        refresh().catch(() => setError("Billing is temporarily unavailable. Please reload."));
    }, [refresh]);
    useEffect(() => {
        if (!waiting) return;
        let stop = false,
            tries = 0;
        const poll = async () => {
            try {
                const b: BillingStatus = await billingRequest();
                if (stop) return;
                setBilling(b);
                if (b.plan === waiting && !b.changing) {
                    setWaiting(undefined);
                    setNotice("Your " + name(waiting) + " plan is active.");
                    return;
                }
            } catch {}
            if (++tries >= 15) {
                setWaiting(undefined);
                setNotice("Waiting for confirmation. Check your balance again shortly.");
                return;
            }
            if (!stop) timer = setTimeout(poll, 2000);
        };
        let timer = setTimeout(poll, 500);
        return () => {
            stop = true;
            clearTimeout(timer);
        };
    }, [waiting]);
    useEffect(() => {
        if (details || review) panel.current?.scrollIntoView({ block: "start" });
    }, [details, review]);
    const back = useCallback(() => {
        setDetails(undefined);
        setReview(undefined);
        setError("");
    }, []);
    const complete = useCallback(() => {
        setWaiting(details?.plan);
        setDetails(undefined);
        history.replaceState(history.state, "", "/account#billing");
    }, [details?.plan]);

    async function act(plan: Plan, quote?: ChangeQuote) {
        if (!billing || busy || waiting) return;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (!plan) {
                const u = new URL((await billingRequest({ action: "portal" })).url);
                if (u.origin !== "https://billing.stripe.com") throw Error("Invalid billing portal");
                location.assign(u.href);
                return;
            }
            if (quote) {
                await billingRequest({ action: "change", plan, review: quote });
                setReview(undefined);
                if (plan > quote.from) setWaiting(plan);
                else {
                    await refresh();
                    setNotice(
                        plan === quote.from
                            ? "Downgrade canceled."
                            : "Your new plan starts on " + date(quote.renews) + ".",
                    );
                }
            } else if (billing.plan) {
                const b = await refresh();
                if (!b.plan || b.reserved)
                    throw Error("Please wait for current requests to settle, then review your plan.");
                setReview(changeQuote(b.plan, plan, b.renews, b.scheduled ?? null, b.remaining));
            } else {
                const payload = await billingRequest({ action: "checkout", plan });
                const mode = billing.checkoutMode === "live" ? "live" : "test";
                if (
                    !payload.clientSecret?.startsWith("cs_" + mode + "_") ||
                    !payload.publishableKey?.startsWith("pk_" + mode + "_")
                )
                    throw Error("Checkout unavailable.");
                setDetails({ ...payload, plan });
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "Please try again.");
            setReview(undefined);
            await refresh().catch(() => {});
        } finally {
            setBusy(false);
        }
    }
    const pending = busy || !!waiting;
    const preferred = Number(new URLSearchParams(location.search).get("plan"));
    return (
        <section id="billing" className="plans-panel" ref={panel}>
            <h1 className={details || review ? "sr-only" : "plans-heading"} id="account-title">
                Plans and usage
            </h1>
            {error && (
                <p role="alert" className="plan-message plan-error">
                    {error}
                </p>
            )}
            {waiting || notice ? (
                <p className="plan-message" role="status">
                    {waiting ? "Confirming payment with Stripe…" : notice}
                </p>
            ) : null}
            {!billing ? (
                !error && <p role="status">Loading plans…</p>
            ) : details ? (
                <EmbeddedCheckoutPanel details={details} onComplete={complete} onCancel={back} />
            ) : review ? (
                <PlanReview quote={review} busy={pending} back={back} confirm={() => act(review.target, review)} />
            ) : (
                <>
                    <div className="plan-usage">
                        <div>
                            <strong>{name(billing.plan)} plan</strong>
                            <p>Renews {date(billing.renews)}</p>
                        </div>
                        <div className="plan-meter">
                            <div>
                                <span>AI credits remaining</span>
                                <strong>
                                    {usd(billing.remaining)} of {usd(billing.allowance)}
                                </strong>
                            </div>
                            <progress
                                aria-label="Credits remaining"
                                value={billing.remaining}
                                max={billing.allowance}
                            />
                            {!!billing.reserved && <p>{usd(billing.reserved)} reserved for requests</p>}
                            {!!billing.carried && <p>Includes {usd(billing.carried)} carried over</p>}
                        </div>
                        {(!!billing.plan || billing.paymentAttention) && billing.portal && (
                            <button type="button" className="plan-back" disabled={pending} onClick={() => act(0)}>
                                Manage billing ↗
                            </button>
                        )}
                    </div>
                    {usage&&<StorageMeter usage={usage}/>}
                    {billing.paymentReviewRequired || billing.paymentAttention ? (
                        <p role="alert" className="plan-message plan-error">
                            {billing.paymentReviewRequired
                                ? "Billing is paused for review. Contact support."
                                : "Please update your payment method in Manage billing."}
                        </p>
                    ) : null}
                    {billing.changing && !waiting ? (
                        <p className="plan-message">
                            Change to {name(billing.changing)} pending.{" "}
                            <button className="plan-back" disabled={busy} onClick={() => act(billing.changing!)}>
                                Review again
                            </button>
                        </p>
                    ) : null}
                    {billing.scheduled && !billing.changing && (
                        <p className="plan-message">
                            {name(billing.scheduled)} starts {date(billing.renews)} with any unused paid credits.{" "}
                            <button className="plan-back" disabled={pending} onClick={() => act(billing.plan)}>
                                Keep {name(billing.plan)}
                            </button>
                        </p>
                    )}
                    <PricingCards
                        key={billing.plan}
                        billing={billing}
                        pending={pending}
                        onChoose={act}
                        initial={proOptions.find((n) => n === preferred)}
                    />
                    <p className="plan-fine">
                        {billing.checkoutMode === "test" ? "Test mode. " : ""}Monthly prices include tax. No automatic
                        overages.{" "}
                        {billing.plan
                            ? "Upgrades use your remaining credits. Downgrades start at renewal and carry remaining credits into that month."
                            : "Unused credits reset at renewal unless you downgrade."}
                    </p>
                </>
            )}
        </section>
    );
}
