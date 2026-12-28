import { toggleDiscountCodeAction } from "@/app/actions/admin";
import { AdminFormDialog } from "@/components/admin/admin-form-dialog";
import { DiscountCodeForm } from "@/components/admin/discount-code-form";
import { PanelHeading, PanelNote } from "@/components/admin/panel";
import { Button } from "@/components/ui/button";
import { listDiscountOffers } from "@/lib/discount-codes";
import { discountOfferLabel } from "@/lib/discounts";
import { ADMIN_ERROR_MESSAGES } from "@/lib/admin-messages";

export const metadata = { title: "Discounts" };

export default async function AdminDiscountCodesPage() {
  const loaded = await listDiscountOffers();

  return (
    <>
      <PanelHeading
        title="Discounts"
        body="A host enters the code on the plan card. The amount due drops, and a use is counted only after the payment is confirmed."
        action={
          <AdminFormDialog
            trigger="Add code"
            title="New code"
            description="The host types this on the plan card before paying."
          >
            <DiscountCodeForm />
          </AdminFormDialog>
        }
      />
      {!loaded.ok ? (
        <PanelNote>
          {loaded.missing
            ? ADMIN_ERROR_MESSAGES.missingSchema
            : "Could not load discount codes."}
        </PanelNote>
      ) : loaded.offers.length > 0 ? (
        <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {loaded.offers.map((offer) => (
            <li
              key={offer.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <p className="text-sm">{discountOfferLabel(offer)}</p>
              <form action={toggleDiscountCodeAction}>
                <input type="hidden" name="id" value={offer.id} />
                <input
                  type="hidden"
                  name="active"
                  value={offer.active ? "false" : "true"}
                />
                <Button type="submit" size="sm" variant="outline">
                  {offer.active ? "Turn off" : "Turn on"}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <PanelNote>No discount codes yet.</PanelNote>
      )}
    </>
  );
}
