function asOrigin(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function isPublicHttpsOrigin(origin: string | null | undefined): boolean {
  if (!origin?.startsWith("https://")) return false;
  try {
    const { hostname } = new URL(origin);
    return hostname.includes(".") && !/^(?:localhost|127\.)/i.test(hostname) &&
      hostname !== "thewall.vercel.com";
  } catch {
    return false;
  }
}

export function configuredSiteOrigin(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = asOrigin(env.NEXT_PUBLIC_SITE_URL);
  if (isPublicHttpsOrigin(explicit)) return explicit;
  const hosted = asOrigin(env.VERCEL_PROJECT_PRODUCTION_URL);
  if (isPublicHttpsOrigin(hosted)) return hosted;
  return explicit;
}
