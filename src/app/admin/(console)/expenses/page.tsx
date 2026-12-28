import { AdminFormDialog } from "@/components/admin/admin-form-dialog";
import { ExpenseForm } from "@/components/admin/expense-form";
import {
  AdminStat,
  PanelHeading,
  PanelNote,
  PanelTable,
} from "@/components/admin/panel";
import { RemoveExpenseButton } from "@/components/admin/remove-expense-button";
import {
  formatExpenseAmount,
  formatExpenseDay,
  formatExpenseMonthTotals,
} from "@/lib/admin-expenses";
import { loadExpenses } from "@/lib/admin-server";
import { localDateISO } from "@/lib/entitlements";

export const metadata = { title: "Expenses" };

export default async function AdminExpensesPage() {
  const loaded = await loadExpenses();
  const today = localDateISO("Asia/Manila", new Date());

  return (
    <>
      <PanelHeading
        title="Expenses"
        body="Log what you paid to run the app, such as Supabase or Vercel. Use the amount and currency on the receipt."
        action={
          <AdminFormDialog
            trigger="Add expense"
            title="New expense"
            description="Use the amount and currency on the receipt."
          >
            <ExpenseForm today={today} />
          </AdminFormDialog>
        }
      />
      {!loaded.ok ? <PanelNote>{loaded.message}</PanelNote> : null}
      {loaded.ok ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <AdminStat
              label="This month"
              value={formatExpenseMonthTotals(loaded.data.summary.month)}
            />
            <AdminStat
              label="All time"
              value={formatExpenseMonthTotals(loaded.data.summary.total)}
            />
            <AdminStat
              label="Entries"
              value={String(loaded.data.rows.length)}
            />
          </dl>
          {loaded.data.rows.length === 0 ? (
            <PanelNote>No expenses logged yet.</PanelNote>
          ) : (
            <PanelTable>
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Paid on</th>
                    <th className="px-4 py-3 font-medium">Vendor</th>
                    <th className="px-4 py-3 font-medium">Note</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loaded.data.rows.map((expense) => (
                    <tr
                      key={expense.id}
                      className="border-t border-[var(--border)]"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatExpenseDay(expense.paidOn)}
                      </td>
                      <td className="px-4 py-3">{expense.vendor}</td>
                      <td className="px-4 py-3 text-[var(--muted)]">
                        {expense.note ?? "—"}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatExpenseAmount(
                          expense.amountMinor,
                          expense.currency,
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <RemoveExpenseButton id={expense.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </PanelTable>
          )}
        </>
      ) : null}
    </>
  );
}
