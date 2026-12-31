export const billingSchema = `
CREATE TABLE IF NOT EXISTS uml_billing_account (
  user_id text PRIMARY KEY,
  stripe_customer text UNIQUE,
  stripe_subscription text UNIQUE,
  checkout_id text,
  plan integer NOT NULL DEFAULT 0 CHECK(plan IN (0,20,100,200,500,1000)),
  paid_start timestamptz,
  paid_end timestamptz
);
ALTER TABLE uml_billing_account ADD COLUMN IF NOT EXISTS payment_review_required boolean NOT NULL DEFAULT false;
ALTER TABLE uml_billing_account ADD COLUMN IF NOT EXISTS payment_attention boolean NOT NULL DEFAULT false;
ALTER TABLE uml_billing_account ADD COLUMN IF NOT EXISTS scheduled_plan integer CHECK(scheduled_plan IN (20,100,200,500,1000));
ALTER TABLE uml_billing_account ADD COLUMN IF NOT EXISTS plan_change jsonb;
CREATE TABLE IF NOT EXISTS uml_billing_risk_event (
  event_id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES uml_billing_account(user_id),
  event_type text NOT NULL,
  charge_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS uml_billing_paid_invoice (
  invoice_id text PRIMARY KEY,
  event_id text UNIQUE NOT NULL,
  user_id text NOT NULL REFERENCES uml_billing_account(user_id),
  subscription text NOT NULL,
  plan integer NOT NULL CHECK(plan IN (20,100,200,500,1000)),
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL CHECK(period_end > period_start),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS uml_ai_period (
  user_id text NOT NULL REFERENCES uml_billing_account(user_id),
  period_key text NOT NULL,
  allowance bigint NOT NULL,
  spent bigint NOT NULL DEFAULT 0,
  reserved bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id,period_key)
);
ALTER TABLE uml_ai_period ADD COLUMN IF NOT EXISTS rollover_to text;
CREATE TABLE IF NOT EXISTS uml_ai_usage (
  id uuid PRIMARY KEY,
  user_id text NOT NULL,
  period_key text NOT NULL,
  model text NOT NULL,
  hold bigint NOT NULL,
  cost bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  FOREIGN KEY(user_id,period_key) REFERENCES uml_ai_period(user_id,period_key)
);
`;
