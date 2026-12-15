import { ShieldAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { oidcEnabled } from "@/lib/auth/oidc";
import { passwordAuthEnabled } from "@/lib/auth/password-auth";

/** Warns while admin accounts can still be taken over with just a password. */
export async function AuthSecurityBanner() {
  if (oidcEnabled && !passwordAuthEnabled) {
    return null;
  }

  const t = await getTranslations("Admin.authWarning");
  const key = oidcEnabled ? "passwordStillEnabled" : "noOidc";

  return (
    <Alert variant={oidcEnabled ? "default" : "destructive"}>
      <ShieldAlert className="h-4 w-4" />
      <AlertTitle>{t(`${key}.title`)}</AlertTitle>
      <AlertDescription>{t(`${key}.description`)}</AlertDescription>
    </Alert>
  );
}
