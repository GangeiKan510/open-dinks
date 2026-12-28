"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createExpenseAction } from "@/app/actions/admin";
import {
  useAdminFormDialogClose,
  useAdminFormDialogGeneration,
} from "@/components/admin/admin-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EXPENSE_CURRENCIES, type ExpenseCurrency } from "@/lib/admin-expenses";

export function ExpenseForm({
  today,
  onSaved,
}: {
  today: string;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const closeDialog = useAdminFormDialogClose();
  const dialogGeneration = useAdminFormDialogGeneration();
  const [pending, startTransition] = useTransition();
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<ExpenseCurrency>("PHP");
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState("");

  function onSubmit(formData: FormData) {
    const started = dialogGeneration;
    startTransition(async () => {
      const result = await createExpenseAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setVendor("");
      setAmount("");
      setNote("");
      setPaidOn(today);
      toast.success("Expense saved.");
      onSaved?.();
      if (started != null) closeDialog?.(started);
      router.refresh();
    });
  }

  return (
    <form className="space-y-4" action={onSubmit}>
      <input type="hidden" name="currency" value={currency} />
      <div className="space-y-1">
        <Label htmlFor="expense-vendor">Vendor</Label>
        <Input
          id="expense-vendor"
          name="vendor"
          required
          maxLength={80}
          autoComplete="off"
          placeholder="Supabase"
          value={vendor}
          onChange={(event) => setVendor(event.target.value)}
        />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Currency</p>
        <div className="flex flex-wrap gap-2">
          {EXPENSE_CURRENCIES.map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={currency === option ? "default" : "outline"}
              onClick={() => setCurrency(option)}
            >
              {option === "PHP" ? "Pesos" : "Dollars"}
            </Button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="expense-amount">Amount</Label>
          <Input
            id="expense-amount"
            name="amount"
            inputMode="decimal"
            required
            placeholder={currency === "PHP" ? "1450.50" : "25.00"}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="expense-paid-on">Paid on</Label>
          <Input
            id="expense-paid-on"
            name="paidOn"
            required
            placeholder="YYYY-MM-DD"
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="expense-note">Note</Label>
        <Input
          id="expense-note"
          name="note"
          maxLength={200}
          placeholder="Pro plan, December"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <Button type="submit" loading={pending}>
        Save expense
      </Button>
    </form>
  );
}
