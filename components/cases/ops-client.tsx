"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Check, CircleAlert, CircleCheck, Copy, GitCompare, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/ui/empty-state";
import { Checkbox } from "@/components/ui/checkbox";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard } from "@/components/ui/section-card";
import { OpsFavorites } from "@/components/cases/ops-favorites";
import { OpsAdminPanel } from "@/components/cases/ops-admin-panel";
import { OpsChangesDialog } from "@/components/cases/ops-changes-dialog";
import { OpsYearComparison } from "@/components/cases/ops-year-comparison";
import type { OpsYearInfo } from "@/lib/ops/types";
import { fetchJson } from "@/lib/client-fetch";
import { getAopEligibility } from "@/lib/ops/aop-rule";
import { cn } from "@/lib/utils";

const formatDate = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Europe/Berlin" }).format(new Date(value));

export type OpsFixedCodes = {
  letterPost: string;
  letterFax: string;
  flatUnder60: string;
  flatFrom60: string;
};

type OpsResult = {
  opsCode: string;
  description: string;
  operation: string | null;
  monitoring: string | null;
  anesthesia: string | null;
  funding: string | null;
  hygiene: string | null;
  aop115b: boolean;
  hybridDrg: boolean;
};

type OpsResponse = {
  items: OpsResult[];
  total: number;
  fixedCodes: OpsFixedCodes;
  years: OpsYearInfo[];
  defaultYear: number;
};

function CodeRow({
  label,
  value,
  blocked,
}: {
  label: string;
  value: string | null;
  blocked: boolean;
}) {
  const t = useTranslations("Cases.ops");
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be unavailable (insecure context); the code stays selectable.
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 border-t border-border py-2 first:border-t-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-sm font-semibold tabular-nums select-text">
          {value ?? t("fields.none")}
        </span>
        {value && !blocked ? (
          <button
            type="button"
            onClick={copy}
            aria-label={t("copyAria", { value })}
            title={copied ? t("copied") : t("copy")}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        ) : null}
      </span>
    </div>
  );
}

function CodeGroup({
  title,
  blocked,
  children,
}: {
  title: string;
  blocked: boolean;
  children: React.ReactNode;
}) {
  return (
    <div aria-disabled={blocked || undefined} className={cn(blocked && "opacity-45")}>
      <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function ResultDetail({
  item,
  fixedCodes,
  yearInfo,
}: {
  item: OpsResult;
  fixedCodes: OpsFixedCodes;
  yearInfo: OpsYearInfo;
}) {
  const t = useTranslations("Cases.ops");
  const eligibility = getAopEligibility({ aop115b: item.aop115b, hybridDrg: item.hybridDrg });
  const blocked = !eligibility.allowed;
  const yesNo = (v: boolean) => (v ? t("fields.yes") : t("fields.no"));

  return (
    <SectionCard>
      <div className="space-y-5">
        <div>
          <div className="font-mono text-3xl font-bold tracking-tight text-primary">{item.opsCode}</div>
          <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
        </div>

        <div
          role="status"
          className={cn(
            "flex items-start gap-3 rounded-lg border p-3",
            blocked
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          )}
        >
          {blocked ? <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" /> : <CircleCheck className="mt-0.5 h-5 w-5 shrink-0" />}
          <div className="space-y-1">
            <div className="font-semibold">{blocked ? t("aop.blocked") : t("aop.allowed")}</div>
            {eligibility.reasons.map((reason) => (
              <div key={reason} className="text-sm">
                {t(`aop.reason.${reason}`)}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge variant={item.aop115b ? "secondary" : "destructive"}>
            {t("fields.aop115b")}: {yesNo(item.aop115b)}
          </Badge>
          <Badge variant={item.hybridDrg ? "destructive" : "secondary"}>
            {t("fields.hybrid")}: {yesNo(item.hybridDrg)}
          </Badge>
        </div>
        {yearInfo.hybridYear === null ? <p className="text-xs text-muted-foreground">{t("noHybridList")}</p> : null}
        {yearInfo.hybridProvisional ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {t("hybridProvisional", { year: yearInfo.hybridYear ?? 0 })}
          </p>
        ) : null}

        <CodeGroup title={t("groups.billing")} blocked={blocked}>
          <CodeRow label={t("fields.operation")} value={item.operation} blocked={blocked} />
          <CodeRow label={t("fields.monitoring")} value={item.monitoring} blocked={blocked} />
          <CodeRow label={t("fields.funding")} value={item.funding} blocked={blocked} />
          <CodeRow label={t("fields.hygiene")} value={item.hygiene} blocked={blocked} />
        </CodeGroup>
        <CodeGroup title={t("groups.letters")} blocked={blocked}>
          <CodeRow label={t("fields.letterPost")} value={fixedCodes.letterPost} blocked={blocked} />
          <CodeRow label={t("fields.letterFax")} value={fixedCodes.letterFax} blocked={blocked} />
          <CodeRow label={t("fields.flatUnder60")} value={fixedCodes.flatUnder60} blocked={blocked} />
          <CodeRow label={t("fields.flatFrom60")} value={fixedCodes.flatFrom60} blocked={blocked} />
        </CodeGroup>
        <CodeGroup title={t("groups.anesthesia")} blocked={blocked}>
          <CodeRow label={t("fields.anesthesia")} value={item.anesthesia} blocked={blocked} />
        </CodeGroup>
        <OpsYearComparison opsCode={item.opsCode} />
      </div>
    </SectionCard>
  );
}

export function OpsClient({ isAdmin, defaultYear }: { isAdmin: boolean; defaultYear: number }) {
  const t = useTranslations("Cases.ops");
  const locale = useLocale();
  const [input, setInput] = useState("");
  const query = useDebouncedValue(input.trim(), 250);
  const [selected, setSelected] = useState<string | null>(null);
  const [showHybrid, setShowHybrid] = useState(true);
  const [showNo115b, setShowNo115b] = useState(true);
  const [year, setYear] = useState(defaultYear);
  const [changesOpen, setChangesOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ["ops", year, query, !showHybrid, !showNo115b],
    queryFn: () =>
      fetchJson<OpsResponse>(
        `/api/ops?q=${encodeURIComponent(query)}&year=${year}&hideHybrid=${showHybrid ? 0 : 1}&hideNo115b=${showNo115b ? 0 : 1}`
      ),
    placeholderData: keepPreviousData,
  });

  const items = data?.items ?? [];
  const current = items.find((i) => i.opsCode === selected) ?? items[0] ?? null;
  const yearInfo = data?.years.find((y) => y.year === year);
  const hasData = Boolean(yearInfo?.anhang2);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 hidden text-sm text-muted-foreground sm:block">{t("description")}</p>
      </div>

      {data ? (
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label={t("year.label")}
            size="sm"
            value={String(year)}
            onValueChange={(v) => {
              setYear(Number(v));
              setSelected(null);
            }}
            items={data.years.map((y) => ({
              value: String(y.year),
              label: y.anhang2 ? String(y.year) : `${y.year} · ${t("year.noData")}`,
              buttonProps: { disabled: !y.anhang2 && y.year !== year },
            }))}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => setChangesOpen(true)}>
            <GitCompare className="h-4 w-4" />
            {t("year.showChanges", { previousYear: year - 1 })}
          </Button>
        </div>
      ) : null}

      {yearInfo ? (
        <div className="flex flex-wrap gap-x-6 gap-y-0.5 text-xs text-muted-foreground">
          {(["anhang2", "hybrid"] as const).map((kind) => {
            const f = yearInfo[kind];
            if (kind === "hybrid" && !f && yearInfo.hybridProvisional) {
              return (
                <span key={kind} className="text-amber-700 dark:text-amber-300">
                  {t("hybridProvisional", { year: yearInfo.hybridYear ?? 0 })}
                </span>
              );
            }
            return (
              <span key={kind}>
                <span className="font-medium">{t(`dataset.${kind}`)}: </span>
                {f ? (
                  <>
                    <span className="hidden sm:inline">{f.fileName} · </span>
                    {t("dataset.info", { rows: f.rowCount, date: formatDate(f.uploadedAt, locale) })}
                  </>
                ) : (
                  t("dataset.none")
                )}
              </span>
            );
          })}
        </div>
      ) : null}

      {!hasData ? (
        <EmptyState
          icon={Search}
          title={t("noData.title")}
          description={isAdmin ? t("noData.adminDescription") : t("noData.description")}
        />
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchAria")}
              autoComplete="off"
              className="h-11 pl-10 text-base"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="hidden text-xs text-muted-foreground sm:inline">{t("filters.label")}</span>
            <div className="flex items-center gap-2">
              <Checkbox id="ops-show-hybrid" checked={showHybrid} onCheckedChange={(v) => setShowHybrid(v === true)} />
              <Label htmlFor="ops-show-hybrid" className="font-normal">{t("filters.showHybrid")}</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="ops-show-no115b" checked={showNo115b} onCheckedChange={(v) => setShowNo115b(v === true)} />
              <Label htmlFor="ops-show-no115b" className="font-normal">{t("filters.showNo115b")}</Label>
            </div>
          </div>

          {query === "" ? null : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noResults")}</p>
          ) : (
            <div className="grid gap-4 md:items-start md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <div id="ops-results" className="min-w-0 scroll-mt-20 space-y-2 md:order-first">
                <p className="hidden text-xs text-muted-foreground md:block">
                  {t("resultCount", { shown: items.length, total: data?.total ?? items.length })}
                </p>
                <div className="space-y-1.5">
                  {items.map((item) => (
                    <button
                      key={item.opsCode}
                      type="button"
                      aria-pressed={item.opsCode === current?.opsCode}
                      onClick={() => {
                        setSelected(item.opsCode);
                        if (window.innerWidth < 768) window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={cn(
                        "flex w-full flex-col gap-0.5 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:bg-muted",
                        item.opsCode === current?.opsCode && "border-primary bg-primary-subtle"
                      )}
                    >
                      <span className="font-mono text-sm font-semibold">{item.opsCode}</span>
                      <span className="line-clamp-2 text-sm">{item.description.split(": ").slice(-1)[0]}</span>
                      {item.description.includes(": ") ? (
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          {item.description.slice(0, item.description.lastIndexOf(": "))}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
              {current && data ? (
                <div className="order-first min-w-0 md:order-none">
                  <p className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground md:hidden">
                    <span>{t("resultCount", { shown: items.length, total: data?.total ?? items.length })}</span>
                    {items.length > 1 ? (
                      <a href="#ops-results" className="font-medium text-primary">
                        {t("showAll")}
                      </a>
                    ) : null}
                  </p>
                  {yearInfo ? <ResultDetail item={current} fixedCodes={data.fixedCodes} yearInfo={yearInfo} /> : null}
                </div>
              ) : null}
            </div>
          )}
        </>
      )}

      {isAdmin && data && !hasData ? (
        <OpsAdminPanel key={JSON.stringify(data.fixedCodes)} fixedCodes={data.fixedCodes} defaultOpen />
      ) : null}

      <OpsFavorites
        isAdmin={isAdmin}
        onPick={(code) => {
          setInput(code);
          setSelected(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      {isAdmin && data && hasData ? <OpsAdminPanel key={JSON.stringify(data.fixedCodes)} fixedCodes={data.fixedCodes} /> : null}

      <OpsChangesDialog year={year} open={changesOpen} onOpenChange={setChangesOpen} />
    </div>
  );
}
