import { getNetwork, hasSupabaseConfig, isSimulation } from "@/lib/env";
import { isVercelProduction, productionConfigIssues, type ProductionConfigIssue } from "@/lib/env/production";
import { livePaymentFunding } from "@/lib/payment/deposits";
import { remember } from "@/lib/perf/ttl-cache";
import { createServiceSupabase } from "@/lib/supabase/admin";

export type HealthStatus = "ok" | "missing" | "down";

export type HealthChecks = {
  supabase: HealthStatus;
  payments: HealthStatus;
  event: HealthStatus;
  network: "bsc" | "bsc-testnet" | "unknown";
  simulation: boolean;
  timeAuthority: "database";
  configurationIssues: ProductionConfigIssue[];
  paymentRpc?: HealthStatus;
  gasFunding?: HealthStatus;
};

export function classifyPayments(treasury?: string): HealthStatus {
  if (!treasury || !/^0x[a-fA-F0-9]{40}$/.test(treasury)) return "missing";
  if (treasury.toLowerCase() === "0x0000000000000000000000000000000000000000") {
    return "missing";
  }
  return "ok";
}

export async function readHealth(): Promise<{ ok: boolean; checks: HealthChecks }> {
  let network: HealthChecks["network"] = "unknown";
  try {
    network = getNetwork();
  } catch {
    network = "unknown";
  }

  const checks: HealthChecks = {
    supabase: hasSupabaseConfig() ? "ok" : "missing",
    payments: classifyPayments(process.env.PAYMENT_TREASURY_ADDRESS?.trim()),
    event: "missing",
    network,
    simulation: isSimulation(),
    timeAuthority: "database",
    configurationIssues: productionConfigIssues(),
  };

  if (checks.configurationIssues.length > 0) checks.payments = "missing";
  if (hasSupabaseConfig() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const db = createServiceSupabase();
      const [event, deposits] = await Promise.all([
        db.from("events").select("id").limit(1),
        db.from("payment_deposits").select("fee_tx", { head: true }).limit(1),
      ]);
      checks.supabase = event.error ? "down" : "ok";
      checks.event = event.error ? "down" : event.data?.length ? "ok" : "missing";
      if (deposits.error && checks.payments === "ok") checks.payments = "down";
    } catch {
      checks.supabase = "down";
      checks.event = "down";
    }
  }

  if (isVercelProduction() && checks.payments === "ok" && network !== "unknown") {
    try {
      const funded = await remember(`payment-health:${network}`, 30_000, () => livePaymentFunding(network));
      checks.paymentRpc = "ok";
      checks.gasFunding = funded ? "ok" : "missing";
      if (!funded) checks.payments = "down";
    } catch {
      checks.paymentRpc = "down";
      checks.payments = "down";
    }
  }

  const ok =
    checks.supabase === "ok" &&
    checks.payments === "ok" &&
    checks.event === "ok" &&
    checks.network !== "unknown" &&
    checks.simulation === false;

  return { ok, checks };
}
