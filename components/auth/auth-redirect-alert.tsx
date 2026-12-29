import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";

type AuthRedirectAlertProps = {
  error?: string;
  registrationEnabled: boolean;
  variant: "login" | "register" | "profile";
};

type AlertContent = {
  title: string;
  description?: string;
  linkHref?: string;
  linkLabel?: string;
};

function getAlertContent(
  {
    error,
    registrationEnabled,
    variant,
  }: AuthRedirectAlertProps,
  t: Awaited<ReturnType<typeof getTranslations>>
): AlertContent | null {
  if (!error) {
    return null;
  }

  switch (error) {
    case "BANNED_USER":
      return {
        title: t("redirectAlert.banned.title"),
        description: t("redirectAlert.banned.description"),
      };
    case "signup_disabled":
      if (variant === "login" && registrationEnabled) {
        return {
          title: t("redirectAlert.accountNotFound.title"),
          description: t("redirectAlert.accountNotFound.description"),
          linkHref: "/register",
          linkLabel: t("redirectAlert.accountNotFound.linkLabel"),
        };
      }

      return {
        title: t("redirectAlert.registrationDisabled.title"),
        description: t("redirectAlert.registrationDisabled.description"),
      };
    case "access_denied":
      return {
        title: t("redirectAlert.accessDenied.title"),
      };
    case "account_not_linked":
      return {
        title: t("redirectAlert.accountNotLinked.title"),
        description: t("redirectAlert.accountNotLinked.description"),
      };
    case "email_does_not_match":
      return {
        title: t("redirectAlert.emailMismatch.title"),
        description: t("redirectAlert.emailMismatch.description"),
      };
    case "account_already_linked_to_different_user":
      return {
        title: t("redirectAlert.linkedElsewhere.title"),
        description: t("redirectAlert.linkedElsewhere.description"),
      };
    case "unable_to_link_account":
      return {
        title: t("redirectAlert.linkFailed.title"),
        description: t("redirectAlert.linkFailed.description"),
      };
    case "email_not_found":
      return {
        title: t("redirectAlert.emailMissing.title"),
        description: t("redirectAlert.emailMissing.description"),
      };
    case "invalid_code":
    case "unable_to_get_user_info":
      return {
        title: t("redirectAlert.oidcVerificationFailed.title"),
        description: t("redirectAlert.oidcVerificationFailed.description"),
      };
    default:
      return {
        title:
          variant === "profile"
            ? t("redirectAlert.linkFailed.title")
            : t("redirectAlert.default.title"),
        description: t("redirectAlert.default.description", { code: error }),
      };
  }
}

export async function AuthRedirectAlert(props: AuthRedirectAlertProps) {
  const t = await getTranslations("Auth");
  const content = getAlertContent(props, t);

  if (!content) {
    return null;
  }

  return (
    <Alert variant="destructive" className="mx-auto w-full max-w-md">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{content.title}</AlertTitle>
      <AlertDescription>
        {content.description ? <p>{content.description}</p> : null}
        {content.linkHref && content.linkLabel ? (
          <p className="mt-2">
            <Link href={content.linkHref} className="font-medium underline">
              {content.linkLabel}
            </Link>
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
