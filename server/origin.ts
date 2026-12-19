// Same-origin app: never trust client-provided Host or forwarded headers.
export const productionOrigin = "https://reactjsinsights.vercel.app";

export function localDemo(env: NodeJS.ProcessEnv = process.env) {
  return (
    env.NODE_ENV === "development" &&
    env.PG_DEMO === "1" &&
    !env.VERCEL &&
    !env.VERCEL_ENV
  );
}

export function trustedOrigin(env: NodeJS.ProcessEnv = process.env) {
  const local = localDemo(env);
  const configured = env.PG_ORIGIN?.trim();
  const fallback = local
    ? "http://localhost:3000"
    : env.VERCEL_ENV === "preview"
      ? ""
      : productionOrigin;
  try {
    const url = new URL(configured || fallback);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return "";
    if (local) {
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
        return fallback;
      return url.protocol === "http:" ? url.origin : "";
    }
    return url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}

export function acceptsOrigin(
  origin: string | null,
  env: NodeJS.ProcessEnv = process.env,
) {
  return !!origin && origin === trustedOrigin(env);
}
