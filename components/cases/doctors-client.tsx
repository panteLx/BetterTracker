"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Contact, Copy, Pencil, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { DoctorSheet } from "@/components/cases/doctor-sheet";
import { fetchJson } from "@/lib/client-fetch";
import { cn } from "@/lib/utils";
import { matchesDoctor } from "@/lib/doctor-search";
import { formatPhone } from "@/lib/format-phone";
import type { Doctor } from "@/lib/services/doctor-service";

function CopyButton({ text, aria }: { text: string; aria: string }) {
  const t = useTranslations("Cases.doctors");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      // navigator.clipboard is undefined over plain HTTP; this then throws.
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t("toast.copyFailed"));
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="size-7 shrink-0 text-muted-foreground"
      onClick={copy}
      aria-label={aria}
      title={copied ? t("copied") : t("copy")}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

// Shared by header and rows so the columns line up; below lg each row is a stacked card.
const ROW_COLUMNS = "lg:grid-cols-[minmax(0,1.2fr)_13rem_13rem_minmax(0,1fr)_2rem]";

function ValueCell({
  label,
  text,
  aria,
  mono = false,
  href,
}: {
  label: string;
  text: string | null;
  aria: string;
  mono?: boolean;
  href?: string;
}) {
  return (
    // Empty values are dropped on phones to keep rows short, but keep their column on desktop.
    <div className={cn("min-w-0 items-center gap-2", text ? "flex" : "hidden lg:flex")}>
      <span className="w-16 shrink-0 text-xs text-muted-foreground lg:hidden">{label}</span>
      {text && href ? (
        <a href={href} className="min-w-0 break-all text-sm underline-offset-2 hover:text-primary hover:underline">
          {text}
        </a>
      ) : (
        <span
          className={cn(
            "min-w-0 break-all text-sm select-text",
            mono && "font-mono tabular-nums",
            !text && "text-muted-foreground"
          )}
        >
          {text ?? "–"}
        </span>
      )}
      {text ? <CopyButton text={text} aria={aria} /> : null}
    </div>
  );
}

// Mirrors the API rule: editing needs write permission in some workspace.
export function DoctorsClient({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations("Cases.doctors");
  const [search, setSearch] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);

  const { data, isError } = useQuery({
    queryKey: ["doctors"],
    queryFn: () => fetchJson<{ items: Doctor[] }>("/api/doctors"),
  });
  const doctors = data?.items ?? [];
  const visible = doctors.filter((doctor) => matchesDoctor(doctor, search));

  function openSheet(doctor: Doctor | null) {
    setEditing(doctor);
    setSheetOpen(true);
  }

  const addButton = (
    <Button onClick={() => openSheet(null)}>
      <Plus className="h-4 w-4" />
      {t("add")}
    </Button>
  );

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} actions={canEdit ? addButton : undefined} />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="pl-9"
        />
      </div>

      {isError && !data ? (
        <EmptyState icon={Contact} title={t("loadFailed")} />
      ) : doctors.length === 0 ? (
        <EmptyState icon={Contact} title={t("empty.title")} description={canEdit ? t("empty.description") : undefined} />
      ) : visible.length === 0 ? (
        <EmptyState icon={Search} title={t("noMatch")} />
      ) : (
        <SectionCard noPadding>
          <div
            aria-hidden
            className={cn(
              "hidden gap-x-4 border-b border-border px-6 pb-2 text-xs font-medium text-muted-foreground lg:grid",
              ROW_COLUMNS
            )}
          >
            <span>{t("name")}</span>
            <span>{t("phone")}</span>
            <span>{t("fax")}</span>
            <span>{t("email")}</span>
          </div>
          <ul className="divide-y divide-border">
            {visible.map((doctor) => (
              <li
                key={doctor.id}
                className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-6 py-3", ROW_COLUMNS)}
              >
                <span className="min-w-0 break-words font-medium">{doctor.name}</span>
                {canEdit ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="lg:order-last"
                    onClick={() => openSheet(doctor)}
                    aria-label={t("editAria", { name: doctor.name })}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                ) : (
                  <span aria-hidden className="lg:order-last" />
                )}
                <div className="col-span-2 flex flex-col gap-1 lg:contents">
                  <ValueCell
                    label={t("phone")}
                    text={doctor.phone ? formatPhone(doctor.phone) : null}
                    aria={t("copyAria", { label: t("phone"), name: doctor.name })}
                    mono
                  />
                  <ValueCell
                    label={t("fax")}
                    text={doctor.fax ? formatPhone(doctor.fax) : null}
                    aria={t("copyAria", { label: t("fax"), name: doctor.name })}
                    mono
                  />
                  <ValueCell
                    label={t("email")}
                    text={doctor.email}
                    href={doctor.email ? `mailto:${doctor.email}` : undefined}
                    aria={t("copyEmailAria", { name: doctor.name })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {canEdit ? (
        <DoctorSheet open={sheetOpen} onOpenChange={setSheetOpen} doctor={editing} />
      ) : null}
    </>
  );
}
