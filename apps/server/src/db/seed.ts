import { sqlite } from "./client.js";

export async function bootstrapDatabase() {
  await sqlite.batch(
    [
      `create table if not exists incidents (id text primary key, title text not null, service text not null, severity text not null, status text not null, first_seen text not null, last_seen text not null, occurrences integer not null, owner text not null, fingerprint text not null)`,
      `create table if not exists commits (sha text primary key, incident_id text not null, message text not null, author text not null, repo text not null, deployed_at text not null, risk_score real not null, url text not null)`,
      `create table if not exists alerts (id text primary key, incident_id text not null, source text not null, title text not null, severity text not null, timestamp text not null, status text not null)`,
      `create table if not exists slack_messages (id text primary key, incident_id text not null, channel text not null, author text not null, text text not null, timestamp text not null, sentiment text not null)`,
      `create table if not exists metric_anomalies (id text primary key, incident_id text not null, metric text not null, service text not null, baseline real not null, observed real not null, unit text not null, timestamp text not null)`
    ],
    "write"
  );

  const count = await sqlite.execute("select count(*) as total from incidents");
  if (Number(count.rows[0]?.total ?? 0) > 0) return;

  await sqlite.batch(
    [
      `insert into incidents values ('inc_checkout_502','Checkout API 502 spike after deploy','checkout-api','critical','investigating','2026-05-25T07:32:00.000Z','2026-05-25T08:08:00.000Z',1842,'payments-platform','sentry:checkout-api:502:payment-intent')`,
      `insert into incidents values ('inc_auth_latency','Auth token verification p95 regression','identity-edge','high','open','2026-05-25T06:48:00.000Z','2026-05-25T08:03:00.000Z',712,'identity','datadog:identity-edge:p95')`,
      `insert into incidents values ('inc_ingest_queue','Telemetry ingest queue saturation','ingest-worker','medium','mitigated','2026-05-25T05:10:00.000Z','2026-05-25T07:45:00.000Z',339,'observability','pagerduty:ingest-worker:queue-depth')`,
      `insert into commits values ('9f41c2a','inc_checkout_502','refactor payment intent retry envelope','Mira Chen','coral/checkout','2026-05-25T07:18:00.000Z',0.91,'https://github.com/coral/checkout/commit/9f41c2a')`,
      `insert into commits values ('a72e31d','inc_checkout_502','tighten gateway timeout budget','Ishan Rao','coral/checkout','2026-05-25T07:12:00.000Z',0.76,'https://github.com/coral/checkout/commit/a72e31d')`,
      `insert into commits values ('cf08aa1','inc_auth_latency','cache jwks lookup per tenant','Lina Park','coral/identity','2026-05-25T06:22:00.000Z',0.84,'https://github.com/coral/identity/commit/cf08aa1')`,
      `insert into alerts values ('pd-8412','inc_checkout_502','PagerDuty','Checkout elevated 5xx burn rate','critical','2026-05-25T07:34:00.000Z','triggered')`,
      `insert into alerts values ('dd-9121','inc_checkout_502','Datadog','payment_gateway_errors above baseline','critical','2026-05-25T07:31:00.000Z','alert')`,
      `insert into alerts values ('se-1188','inc_checkout_502','Sentry','TimeoutError in createPaymentIntent','high','2026-05-25T07:33:00.000Z','unresolved')`,
      `insert into alerts values ('dd-4451','inc_auth_latency','Datadog','identity-edge p95 > 900ms','high','2026-05-25T06:52:00.000Z','alert')`,
      `insert into slack_messages values ('sl-1','inc_checkout_502','#inc-checkout','nora','Seeing retries stack up after the 12:48 IST deploy. Gateway is returning slower than usual.','2026-05-25T07:39:00.000Z','urgent')`,
      `insert into slack_messages values ('sl-2','inc_checkout_502','#inc-checkout','mira','9f41c2a touched retry envelope and may amplify timeout pressure. Preparing rollback candidate.','2026-05-25T07:43:00.000Z','urgent')`,
      `insert into slack_messages values ('sl-3','inc_checkout_502','#payments','ishan','Datadog shows payment_gateway_errors moving with checkout-api deploy marker.','2026-05-25T07:47:00.000Z','neutral')`,
      `insert into metric_anomalies values ('mt-1','inc_checkout_502','checkout.error_rate','checkout-api',0.4,8.7,'percent','2026-05-25T07:35:00.000Z')`,
      `insert into metric_anomalies values ('mt-2','inc_checkout_502','gateway.timeout_ms_p95','checkout-api',420,2200,'ms','2026-05-25T07:36:00.000Z')`,
      `insert into metric_anomalies values ('mt-3','inc_auth_latency','auth.verify_token_p95','identity-edge',180,940,'ms','2026-05-25T06:53:00.000Z')`
    ],
    "write"
  );
}
