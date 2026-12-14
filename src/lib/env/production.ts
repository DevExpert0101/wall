import { AppError, ERROR_CODES } from "@/lib/errors";
import { configuredSiteOrigin, isPublicHttpsOrigin } from "@/lib/env/site-origin";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const SECP256K1_ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export type ProductionEnvSnapshot = {
  vercelEnv?: string;
  siteUrl?: string;
  supabaseUrl?: string;
  anonKey?: string;
  serviceRole?: string;
  publicNetwork?: string;
  serverNetwork?: string;
  serverTreasury?: string;
  gasKey?: string;
  depositSecret?: string;
  simulateLive?: string;
  simulateArchive?: string;
};

export type ProductionConfigIssue =
  | "siteOrigin"
  | "database"
  | "paymentNetwork"
  | "treasury"
  | "gasWallet"
  | "depositEncryption"
  | "simulation";

export function isVercelProduction(env = process.env.VERCEL_ENV): boolean {
  return env === "production";
}

/** `next build` prerender. Runtime requests must still fail closed. */
export function isNextProductionBuild(phase = process.env.NEXT_PHASE): boolean {
  return phase === "phase-production-build";
}

function flagOn(value: string | undefined): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

function looksLikeAddress(value: string | undefined): boolean {
  return Boolean(value && /^0x[a-fA-F0-9]{40}$/.test(value));
}

function productionProblems(input: ProductionEnvSnapshot) {
  const problems: { check: ProductionConfigIssue; message: string }[] = [];
  function report(check: ProductionConfigIssue, message: string) {
    problems.push({ check, message });
  }
  if (!isPublicHttpsOrigin(input.siteUrl)) {
    report("siteOrigin", "NEXT_PUBLIC_SITE_URL must resolve to the public HTTPS origin.");
  }
  if (!input.supabaseUrl?.startsWith("https://") || !input.anonKey) {
    report("database", "Supabase URL and anon key are required.");
  }
  if (!input.serviceRole || input.serviceRole.length < 20) {
    report("database", "SUPABASE_SERVICE_ROLE_KEY is required on the server.");
  }
  const network = input.serverNetwork || input.publicNetwork;
  if (network !== "bsc" && network !== "bsc-testnet") {
    report("paymentNetwork", "PAYMENT_NETWORK / NEXT_PUBLIC_PAYMENT_NETWORK must be bsc or bsc-testnet.");
  }
  if (
    input.serverNetwork &&
    input.publicNetwork &&
    input.serverNetwork !== input.publicNetwork
  ) {
    report("paymentNetwork", "PAYMENT_NETWORK and NEXT_PUBLIC_PAYMENT_NETWORK must match.");
  }
  const treasury = input.serverTreasury?.trim();
  if (!looksLikeAddress(treasury) || treasury?.toLowerCase() === ZERO_ADDRESS) {
    report("treasury", "PAYMENT_TREASURY_ADDRESS must be a real wallet, not the zero address.");
  }
  const rawGasKey = input.gasKey?.trim();
  const gasKey = rawGasKey && /^0x[0-9a-fA-F]{64}$/.test(rawGasKey) ? BigInt(rawGasKey) : 0n;
  if (gasKey <= 0n || gasKey >= SECP256K1_ORDER) {
    report("gasWallet", "PAYMENT_GAS_PRIVATE_KEY must be set (a small wallet holding BNB for sweep gas).");
  }
  if (!input.depositSecret || input.depositSecret.trim().length < 32) {
    report("depositEncryption", "DEPOSIT_KEY_SECRET must be set (32+ random characters) to encrypt deposit keys.");
  }
  if (flagOn(input.simulateLive) || flagOn(input.simulateArchive)) {
    report("simulation", "NEXT_PUBLIC_SIMULATE_LIVE and NEXT_PUBLIC_SIMULATE_ARCHIVE must be off in production.");
  }
  return problems;
}

export function evaluateProductionEnv(input: ProductionEnvSnapshot): string[] {
  return productionProblems(input).map(({ message }) => message);
}

export function productionConfigIssues(env: NodeJS.ProcessEnv = process.env): ProductionConfigIssue[] {
  if (!isVercelProduction(env.VERCEL_ENV)) return [];
  return [...new Set(productionProblems(productionEnvFromProcess(env)).map(({ check }) => check))];
}

export function productionEnvFromProcess(
  env: NodeJS.ProcessEnv = process.env,
): ProductionEnvSnapshot {
  return {
    vercelEnv: env.VERCEL_ENV,
    siteUrl: configuredSiteOrigin(env) ?? undefined,
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRole: env.SUPABASE_SERVICE_ROLE_KEY,
    publicNetwork: env.NEXT_PUBLIC_PAYMENT_NETWORK,
    serverNetwork: env.PAYMENT_NETWORK,
    serverTreasury: env.PAYMENT_TREASURY_ADDRESS,
    gasKey: env.PAYMENT_GAS_PRIVATE_KEY,
    depositSecret: env.DEPOSIT_KEY_SECRET,
    simulateLive: env.NEXT_PUBLIC_SIMULATE_LIVE ?? env.SIMULATE_LIVE,
    simulateArchive: env.NEXT_PUBLIC_SIMULATE_ARCHIVE ?? env.SIMULATE_ARCHIVE,
  };
}

/**
 * ISSUE-022: called where money starts to move (a new checkout). A production
 * deployment with an incomplete contract refuses to sell; reading stays up.
 */
export function assertProductionEnv(env: NodeJS.ProcessEnv = process.env): void {
  if (!isVercelProduction(env.VERCEL_ENV)) return;
  const problems = evaluateProductionEnv(productionEnvFromProcess(env));
  if (problems.length > 0) {
    console.error(
      JSON.stringify({
        level: "error",
        source: "the-wall",
        code: ERROR_CODES.CONFIG,
        problems,
      }),
    );
    throw new AppError(
      ERROR_CODES.CONFIG,
      "Publishing is paused while this Wall is being set up. Reading still works.",
      503,
    );
  }
}
