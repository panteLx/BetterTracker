import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { ac, roles } from "@/lib/auth/access-control";
import { env } from "@/lib/env";
import { handleFirstUserPromotion } from "@/lib/auth/first-user";
import { oidcConfig } from "@/lib/auth/oidc";
import { OIDC_PROVIDER_ID } from "@/lib/auth/oidc-constants";
import { oidcCompat } from "@/lib/auth/oidc-compat";
import { SESSION_FRESH_AGE_SECONDS } from "@/lib/auth/session-policy";
import { passwordAuthEnabled } from "@/lib/auth/password-auth";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/lib/auth/password-policy";
import { getRegistrationEnabled } from "@/lib/services/admin-settings-service";
import { getAuditContextFromHeaders, logAuditEvent } from "@/lib/audit-log";

const adminPlugin = admin({
  defaultRole: "user",
  ac,
  roles,
});

// A registration always creates a session right after the user row is
// inserted, which would otherwise also fire the session.create hook and log
// a redundant "user_login" alongside "user_registered". This tracks users
// whose account was just created so that immediate follow-up session is
// skipped, regardless of which auth method (credentials or OIDC) created it.
const recentlyRegisteredUserIds = new Map<string, number>();
const REGISTRATION_DEDUPE_WINDOW_MS = 60_000;

function markUserJustRegistered(userId: string) {
  const now = Date.now();
  for (const [id, registeredAt] of recentlyRegisteredUserIds) {
    if (now - registeredAt > REGISTRATION_DEDUPE_WINDOW_MS) {
      recentlyRegisteredUserIds.delete(id);
    }
  }
  recentlyRegisteredUserIds.set(userId, now);
}

function consumeJustRegistered(userId: string) {
  if (!recentlyRegisteredUserIds.has(userId)) return false;
  recentlyRegisteredUserIds.delete(userId);
  return true;
}

const oidcPlugin = oidcConfig
  ? genericOAuth({
      config: [oidcConfig],
    })
  : null;

// `X-Forwarded-For` is only trustworthy when a reverse proxy we control wrote
// it. With TRUSTED_PROXY_CIDRS set, Better Auth strips the chain down to the
// first untrusted hop and rate-limit buckets are per client IP. Without it the
// header is client-supplied — an attacker could rotate it to get a fresh bucket
// per request — so it is ignored entirely and every caller shares one bucket,
// which cannot be bypassed but has to be roomier to stay usable for a team.
const hasTrustedProxies = env.trustedProxies.length > 0;

const ipAddressOptions = hasTrustedProxies
  ? { trustedProxies: env.trustedProxies }
  : { ipAddressHeaders: [] };

export const auth = betterAuth({
  secret: env.authSecret,
  advanced: {
    ipAddress: ipAddressOptions,
  },
  rateLimit: {
    customRules: {
      "/sign-in/email": { window: 60, max: hasTrustedProxies ? 5 : 20 },
      "/sign-up/email": { window: 300, max: hasTrustedProxies ? 3 : 10 },
    },
  },
  baseURL: {
    fallback: env.authUrl,
    allowedHosts: env.authAllowedHosts,
    protocol: env.authProtocol,
  },
  basePath: "/api/auth",
  trustedOrigins: env.authTrustedOrigins,
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: {
      ...schema,
    },
  }),
  emailAndPassword: {
    enabled: passwordAuthEnabled,
    disableSignUp: false,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
  },
  // Lets a signed-in user link the identity provider from their profile even if
  // it does not assert `email_verified` (the addresses must still match).
  // Signing in never links by itself: local addresses are unverified, so anyone
  // could have registered one before its owner arrives through OIDC.
  account: {
    accountLinking: {
      trustedProviders: [OIDC_PROVIDER_ID],
    },
  },
  // Deleting an account is destructive, so it needs a recent sign-in.
  session: {
    freshAge: SESSION_FRESH_AGE_SECONDS,
  },
  plugins: oidcPlugin
    ? [oidcPlugin, oidcCompat, adminPlugin]
    : [adminPlugin],
  user: {
    // Off: addresses are never verified (no mail delivery), and the profile
    // route enforces the same rule for the UI's own email change.
    changeEmail: {
      enabled: false,
    },
    deleteUser: {
      enabled: true,
      beforeDelete: async (deletingUser) => {
        await logAuditEvent({
          actorUserId: deletingUser.id,
          action: "user_self_deleted",
          resourceType: "user",
          resourceId: deletingUser.id,
          severity: "warning",
        });
      },
    },
    additionalFields: {
      canAccessTrackers: {
        type: "boolean",
        required: true,
        defaultValue: true,
        input: false,
      },
      canAccessCases: {
        type: "boolean",
        required: true,
        defaultValue: true,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async () => {
          const registrationEnabled = await getRegistrationEnabled();
          if (!registrationEnabled) {
            throw new Error("Registration is currently disabled.");
          }
        },
        after: async (createdUser, context) => {
          if (createdUser?.id) {
            await handleFirstUserPromotion(createdUser.id);
            markUserJustRegistered(createdUser.id);
            try {
              await logAuditEvent({
                actorUserId: createdUser.id,
                action: "user_registered",
                resourceType: "user",
                resourceId: createdUser.id,
                severity: "info",
                ...getAuditContextFromHeaders(context?.headers),
                metadata: { email: createdUser.email, name: createdUser.name },
              });
            } catch {
              // Never break registration if audit logging fails
            }
          }
        },
      },
    },
    session: {
      create: {
        after: async (session, context) => {
          if (!session?.userId) return;
          if (consumeJustRegistered(session.userId)) return;
          try {
            await logAuditEvent({
              actorUserId: session.userId,
              action: "user_login",
              resourceType: "user",
              resourceId: session.userId,
              severity: "info",
              ...getAuditContextFromHeaders(context?.headers),
            });
          } catch {
            // Never break login if audit logging fails
          }
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session.session;
export type AuthUser = typeof auth.$Infer.Session.user;
