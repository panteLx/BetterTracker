import { env } from "@/lib/env";
import { oidcEnabled } from "@/lib/auth/oidc";

// Never lock everyone out: without OIDC there is no other way to sign in, so
// the flag is ignored rather than leaving the instance unreachable.
export const passwordAuthEnabled = env.authPasswordEnabled || !oidcEnabled;

if (!env.authPasswordEnabled && !oidcEnabled) {
  console.warn(
    "AUTH_PASSWORD_ENABLED=false is ignored because OIDC is not configured."
  );
}
