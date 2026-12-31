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
CREATE TABLE IF NOT EXISTS uml_ai_period (
  user_id text NOT NULL REFERENCES uml_billing_account(user_id),
  period_key text NOT NULL,
  allowance bigint NOT NULL,
  spent bigint NOT NULL DEFAULT 0,
  reserved bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id,period_key)
);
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
