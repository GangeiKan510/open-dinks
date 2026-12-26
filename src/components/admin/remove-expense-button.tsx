"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { deleteExpenseAction } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";

export function RemoveExpenseButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      loading={pending}
      onClick={() => {
        startTransition(async () => {
          const formData = new FormData();
          formData.set("id", id);
          const result = await deleteExpenseAction(formData);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("Expense removed.");
          router.refresh();
        });
      }}
    >
      Remove
    </Button>
  );
}
