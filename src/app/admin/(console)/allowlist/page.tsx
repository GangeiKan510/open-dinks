import { AdminFormDialog } from "@/components/admin/admin-form-dialog";
import {
  AllowlistForm,
  RemoveAllowlistButton,
} from "@/components/admin/allowlist-form";
import { PanelHeading, PanelNote } from "@/components/admin/panel";
import { ADMIN_ERROR_MESSAGES } from "@/lib/admin-messages";
import { listBillingAllowlist } from "@/lib/billing-allowlist-server";

export const metadata = { title: "Allowlist" };

export default async function AdminAllowlistPage() {
  const loaded = await listBillingAllowlist();

  return (
    <>
      <PanelHeading
        title="Allowlist"
        body="These emails can use open play and tournament mode without sending a payment. The account still has to sign up with that email."
        action={
          <AdminFormDialog
            trigger="Add email"
            title="Add an email"
            description="The account still has to sign up with this email."
          >
            <AllowlistForm />
          </AdminFormDialog>
        }
      />
      {!loaded.ok ? (
        <PanelNote>
          {loaded.missing
            ? ADMIN_ERROR_MESSAGES.missingSchema
            : "Could not load the allowlist."}
        </PanelNote>
      ) : loaded.entries.length > 0 ? (
        <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {loaded.entries.map((entry) => (
            <li
              key={entry.email}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <p className="text-sm font-medium">{entry.email}</p>
              <RemoveAllowlistButton email={entry.email} />
            </li>
          ))}
        </ul>
      ) : (
        <PanelNote>No emails yet.</PanelNote>
      )}
    </>
  );
}
