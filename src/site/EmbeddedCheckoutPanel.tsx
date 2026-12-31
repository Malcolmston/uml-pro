import type { Plan } from "@/billing/plans";
import { useEffect, useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Stripe } from "@stripe/stripe-js";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";

export type CheckoutDetails = { plan: Plan; clientSecret: string; publishableKey: string };
const clients = new Map<string, Promise<Stripe | null>>();
function stripeClient(key: string) {
    let client = clients.get(key);
    if (!client) {
        client = loadStripe(key);
        clients.set(key, client);
    }
    return client;
}

export function EmbeddedCheckoutPanel({
    details,
    onComplete,
    onCancel,
}: {
    details: CheckoutDetails;
    onComplete: () => void;
    onCancel: () => void;
}) {
    const [stripe, setStripe] = useState<Stripe | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let alive = true;
        stripeClient(details.publishableKey)
            .then((client) => {
                if (alive) {
                    setStripe(client);
                    if (!client) setFailed(true);
                }
            })
            .catch(() => {
                clients.delete(details.publishableKey);
                if (alive) setFailed(true);
            });
        return () => {
            alive = false;
        };
    }, [details.publishableKey]);
    const options = useMemo(
        () => ({ clientSecret: details.clientSecret, onComplete }),
        [details.clientSecret, onComplete],
    );
    return (
        <section className="plan-checkout" aria-labelledby="checkout-title">
            <button type="button" className="plan-back" onClick={onCancel}>
                ← Back to plans
            </button>
            <div className="plan-checkout-title">
                <div>
                    <h2 id="checkout-title">{details.plan === 20 ? "Plus" : "Pro"} subscription</h2>
                    <p>
                        {details.publishableKey.startsWith("pk_live_")
                            ? "$" +
                              details.plan.toLocaleString("en-US") +
                              " in AI credits each month. Tax included. Cancel at renewal."
                            : "Test checkout · No real charges"}
                    </p>
                </div>
                <span>Secure payment via Stripe</span>
            </div>
            {failed ? (
                <p role="alert" className="text-red-700">
                    Stripe checkout could not load. Go back and retry.
                </p>
            ) : stripe ? (
                <EmbeddedCheckoutProvider stripe={stripe} options={options}>
                    <EmbeddedCheckout />
                </EmbeddedCheckoutProvider>
            ) : (
                <p role="status">Loading secure checkout…</p>
            )}
        </section>
    );
}
