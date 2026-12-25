import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { jwtVerify } from "jose";
import { oidcConfig } from "@/lib/auth/oidc";
import {
  OIDC_LEGACY_CALLBACK_PATH,
  OIDC_PROVIDER_ID,
} from "@/lib/auth/oidc-constants";

type SocialProvider = Parameters<
  Parameters<typeof createAuthMiddleware>[0]
>[0]["context"]["socialProviders"][number];

// Better Auth 1.7 moved the OIDC callback to `/callback/:id`. Self-hosters have
// the old URL registered at their identity provider, so keep sending it as the
// `redirect_uri`; next.config.ts forwards the answer to the new route.
function keepLegacyCallbackPath(provider: SocialProvider) {
  provider.callbackPath = OIDC_LEGACY_CALLBACK_PATH;
}

// 1.7 also verifies ID tokens, but only against the provider's JWKS. A provider
// that signs with HS256 (e.g. Authentik without a signing key) publishes none:
// its key is the client secret.
function verifyHmacIdTokens(provider: SocialProvider) {
  const config = provider.idToken;
  const clientSecret = oidcConfig?.clientSecret;
  if (!clientSecret || !config || !("jwks" in config)) return;

  const { issuer, audience, algorithms } = config;
  if (!algorithms?.every((algorithm) => algorithm.startsWith("HS"))) return;

  const key = new TextEncoder().encode(clientSecret);
  provider.idToken = {
    async verify(token, nonce) {
      const { payload } = await jwtVerify(token, key, {
        issuer,
        audience,
        algorithms,
        // Same requirements as Better Auth's own JWKS verification.
        requiredClaims: ["iss", "sub", "aud", "exp", "iat"],
        clockTolerance: 30,
      });
      return !nonce || payload.nonce === nonce;
    },
  };
}

// Patched per request because a provider whose discovery failed at startup is
// only added later. Must be listed after the genericOAuth plugin.
export const oidcCompat = {
  id: "oidc-compat",
  hooks: {
    before: [
      {
        matcher: () => true,
        handler: createAuthMiddleware(async (ctx) => {
          const provider = ctx.context.socialProviders.find(
            (candidate) => candidate.id === OIDC_PROVIDER_ID
          );
          if (!provider) return;
          keepLegacyCallbackPath(provider);
          verifyHmacIdTokens(provider);
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;
