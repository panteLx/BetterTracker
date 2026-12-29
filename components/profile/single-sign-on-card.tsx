"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { OIDC_PROVIDER_ID } from "@/lib/auth/oidc-constants";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";

type SingleSignOnCardProps = {
  linked: boolean;
  providerName: string;
};

export function SingleSignOnCard({
  linked,
  providerName,
}: SingleSignOnCardProps) {
  const t = useTranslations("Profile.sso");
  const [isLinking, setIsLinking] = useState(false);

  async function onLink() {
    setIsLinking(true);
    try {
      const result = await authClient.linkSocial({
        provider: OIDC_PROVIDER_ID,
        callbackURL: "/profile",
        errorCallbackURL: "/profile",
      });
      if (result.error) {
        throw new Error(result.error.message);
      }
    } catch {
      setIsLinking(false);
      toast.error(t("errorToast"));
    }
  }

  return (
    <SectionCard title={t("title")}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t(linked ? "linked" : "description", { provider: providerName })}
        </p>
        {linked ? null : (
          <Button type="button" onClick={onLink} disabled={isLinking}>
            <Link2 className="h-4 w-4" />
            {isLinking ? t("linking") : t("link", { provider: providerName })}
          </Button>
        )}
      </div>
    </SectionCard>
  );
}
