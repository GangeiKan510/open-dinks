"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/app/actions/session";
import { Button } from "@/components/ui/button";
import { PRODUCT_NAME } from "@/lib/facility";
import { cn } from "@/lib/utils";

const GROUPS: {
  label?: string;
  links: { href: string; label: string; exact?: boolean }[];
}[] = [
  {
    links: [{ href: "/admin", label: "Overview", exact: true }],
  },
  {
    label: "Money",
    links: [
      { href: "/admin/sales", label: "Sales" },
      { href: "/admin/expenses", label: "Expenses" },
      { href: "/admin/payments", label: "Payments" },
    ],
  },
  {
    label: "Catalog",
    links: [
      { href: "/admin/plans", label: "Plans" },
      { href: "/admin/allowlist", label: "Allowlist" },
      { href: "/admin/codes", label: "Discounts" },
    ],
  },
  {
    label: "People",
    links: [
      { href: "/admin/users", label: "Accounts" },
      { href: "/admin/activity", label: "Activity" },
      { href: "/admin/feedback", label: "Feedback" },
      { href: "/admin/operators", label: "Operators" },
    ],
  },
] as const;

function linkActive(
  pathname: string,
  link: { href: string; exact?: boolean },
): boolean {
  return link.exact ? pathname === link.href : pathname.startsWith(link.href);
}

export function AdminShell({
  email,
  children,
}: {
  email: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="page-canvas min-h-screen">
      <header className="border-b border-[var(--border)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="font-[family-name:var(--font-logo)] text-2xl leading-none"
            >
              {PRODUCT_NAME}
            </Link>
            <span className="rounded-full border border-[var(--border)] px-2 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--muted)]">
              Operator
            </span>
          </div>
          <div className="flex items-center gap-3">
            {email ? (
              <p className="max-w-56 truncate text-sm text-[var(--muted)]">
                {email}
              </p>
            ) : null}
            <form action={signOutAction}>
              <input type="hidden" name="next" value="/admin/login" />
              <Button variant="outline" type="submit" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-8 md:grid-cols-[11rem_minmax(0,1fr)]">
        <nav
          className="flex gap-4 overflow-x-auto md:flex-col md:gap-5"
          aria-label="Operator"
        >
          {GROUPS.map((group) => (
            <div
              key={group.label ?? "overview"}
              className="flex shrink-0 gap-1 md:flex-col"
            >
              {group.label ? (
                <p className="hidden px-3 pb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--muted)] md:block">
                  {group.label}
                </p>
              ) : null}
              {group.links.map((link) => {
                const active = linkActive(pathname, link);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-full px-3 py-2 text-sm whitespace-nowrap",
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)]",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="min-w-0 space-y-6">{children}</div>
      </div>
    </div>
  );
}
