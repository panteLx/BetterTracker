"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BookSearch,
  ClipboardList,
  Contact,
  FileStack,
  FolderClock,
  ListChecks,
  Microscope,
  Search,
  Settings,
} from "lucide-react";
import {
  segmentedItemClass,
  segmentedTrackClass,
} from "@/components/ui/segmented";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { UserMenu } from "@/components/layout/user-menu";
import { ModuleSwitcher } from "@/components/layout/module-switcher";
import { ThemeToggleButton } from "@/components/layout/theme-toggle";
import { CasesCommandPalette } from "@/components/cases/cases-command-palette";

type CasesHeaderProps = {
  user?: {
    name: string;
    email: string;
    role?: string | null;
    canAccessTrackers?: boolean | null;
    canAccessCases?: boolean | null;
  } | null;
  workspaceId?: string;
};

export function workspaceNavItems(workspaceId: string) {
  return [
    { href: `/cases/${workspaceId}`, key: "board" as const, icon: ClipboardList, exact: true },
    { href: `/cases/${workspaceId}/todos`, key: "todos" as const, icon: ListChecks, exact: false },
    { href: `/cases/${workspaceId}/submissions`, key: "submissions" as const, icon: FolderClock, exact: false },
    { href: `/cases/${workspaceId}/ops`, key: "ops" as const, icon: Search, exact: false },
    { href: `/cases/${workspaceId}/pathology`, key: "pathology" as const, icon: Microscope, exact: false },
    { href: `/cases/${workspaceId}/doctors`, key: "doctors" as const, icon: Contact, exact: false },
    { href: `/cases/${workspaceId}/settings`, key: "settings" as const, icon: Settings, exact: false },
  ];
}

export function isWorkspaceNavItemActive(
  pathname: string,
  item: { href: string; exact: boolean },
) {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href);
}

/** Reference pages that share one "lookup" slot in both the header and the phone bar. */
export function isLookupNavItem(item: { key: string }) {
  return item.key === "ops" || item.key === "pathology" || item.key === "doctors";
}

/**
 * Structural mirror of AppHeader (logo left, nav centered, personal controls
 * right) so the two modules don't read as visually unrelated apps. Kept as
 * its own component rather than parameterizing AppHeader because the nav
 * items are workspace-scoped and only exist once a workspace is selected.
 */
export function CasesHeader({ user, workspaceId }: CasesHeaderProps) {
  const pathname = usePathname();
  const t = useTranslations("Nav");
  const navT = useTranslations("Cases.nav");
  const navItems = workspaceId ? workspaceNavItems(workspaceId) : [];
  const lookupItems = navItems.filter(isLookupNavItem);
  const lookupActive = lookupItems.some((item) => isWorkspaceNavItemActive(pathname, item));

  function renderLookup() {
    return (
      <DropdownMenu key="lookup">
        <DropdownMenuTrigger
          title={navT("lookup")}
          className={segmentedItemClass({ variant: "track", size: "sm", active: lookupActive })}
        >
          <BookSearch className="h-3.5 w-3.5" />
          <span className={lookupActive ? undefined : "sr-only xl:not-sr-only"}>{navT("lookup")}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-44">
          {lookupItems.map((item) => {
            const Icon = item.icon;
            const active = isWorkspaceNavItemActive(pathname, item);
            return (
              <DropdownMenuItem key={item.href} asChild>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(active && "bg-accent")}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {navT(item.key)}
                </Link>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="mx-auto grid h-16 w-full max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-4 px-4 sm:px-6">
        <Link href="/cases?all=1" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileStack className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight inline">
            {t("moduleSwitcher.cases")}
          </span>
        </Link>

        {user && workspaceId ? (
          <nav
            aria-label={t("ariaMainNav")}
            className={segmentedTrackClass(
              "track",
              "hidden justify-self-center md:inline-flex",
            )}
          >
            {navItems.map((item) => {
              if (isLookupNavItem(item)) {
                // The group takes the place of its first member.
                return item === lookupItems[0] ? renderLookup() : null;
              }

              const Icon = item.icon;
              const active = isWorkspaceNavItemActive(pathname, item);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={navT(item.key)}
                  className={segmentedItemClass({ variant: "track", size: "sm", active })}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {/* Inactive labels collapse below xl so the items never collide with the right-hand controls. */}
                  <span className={active ? undefined : "sr-only xl:not-sr-only"}>{navT(item.key)}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}

        <div className="flex shrink-0 items-center gap-1.5 col-start-3">
          {user ? (
            <>
              <CasesCommandPalette workspaceId={workspaceId} />
              <ModuleSwitcher
                canAccessTrackers={user.canAccessTrackers ?? true}
                canAccessCases={user.canAccessCases ?? true}
              />
              <ThemeToggleButton />
              <UserMenu
                name={user.name}
                email={user.email}
                role={user.role}
                mobileLink={
                  workspaceId
                    ? { href: `/cases/${workspaceId}/settings`, label: navT("settings") }
                    : undefined
                }
              />
            </>
          ) : (
            <ThemeToggleButton />
          )}
        </div>
      </div>
    </header>
  );
}
