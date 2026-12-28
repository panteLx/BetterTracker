import { getLocale, getTranslations } from "next-intl/server";
import { PageContainer } from "@/components/layout/page-container";
import { SectionCard } from "@/components/ui/section-card";
import { AppearanceCard } from "@/components/profile/appearance-card";
import { LanguageCard } from "@/components/profile/language-card";
import { AccountDetailsCard } from "@/components/profile/account-details-card";
import { ChangePasswordCard } from "@/components/profile/change-password-card";
import { ensureBootstrapForUser } from "@/lib/bootstrap";
import { SingleSignOnCard } from "@/components/profile/single-sign-on-card";
import { AuthRedirectAlert } from "@/components/auth/auth-redirect-alert";
import { oidcDisplayName, oidcEnabled } from "@/lib/auth/oidc";
import { OIDC_PROVIDER_ID } from "@/lib/auth/oidc-constants";
import { passwordAuthEnabled } from "@/lib/auth/password-auth";
import { env } from "@/lib/env";
import {
  requireUser,
  getActiveSessionsForUser,
  getCurrentUserRecord,
  hasCredentialAccount,
  hasAccount,
} from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils";

type ProfilePageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const { error } = await searchParams;
  const current = await requireUser();
  await ensureBootstrapForUser(current.id);
  const [userRecord, sessions, hasPassword, oidcLinked, t, locale] = await Promise.all([
    getCurrentUserRecord(current.id),
    getActiveSessionsForUser(current.id),
    hasCredentialAccount(current.id),
    hasAccount(current.id, OIDC_PROVIDER_ID),
    getTranslations("Profile"),
    getLocale(),
  ]);

  return (
    <PageContainer
      user={current}
      title={t("title")}
      description={t("description")}
    >
      <AuthRedirectAlert
        error={Array.isArray(error) ? error[0] : error}
        registrationEnabled={false}
        variant="profile"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <AppearanceCard />
        <LanguageCard />

        <AccountDetailsCard
          initialName={userRecord?.name ?? ""}
          initialEmail={userRecord?.email ?? ""}
          role={userRecord?.role ?? null}
          banned={userRecord?.banned ?? false}
        />

        {passwordAuthEnabled ? (
          <ChangePasswordCard hasPassword={hasPassword} />
        ) : null}

        {oidcEnabled ? (
          <SingleSignOnCard linked={oidcLinked} providerName={oidcDisplayName} />
        ) : null}

        <SectionCard
          title={t("sessions.title")}
          titleRight={
            <span className="rounded-pill border border-border bg-card px-2.5 py-0.5 font-subtext text-xs font-medium text-muted-foreground">
              {t("sessions.count", { count: sessions.length })}
            </span>
          }
        >
          <div className="space-y-2">
            {sessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("sessions.empty")}</p>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.id}
                  className="rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-sm"
                >
                  <p className="font-medium">{session.userAgent || t("sessions.unknownDevice")}</p>
                  <p className="font-subtext text-xs text-muted-foreground">
                    {t("sessions.expiresAt", {
                      date: formatDateTime(session.expiresAt, locale, env.timezone),
                    })}
                  </p>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>
    </PageContainer>
  );
}
