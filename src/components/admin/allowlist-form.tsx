"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  addBillingAllowlistAction,
  removeBillingAllowlistAction,
} from "@/app/actions/admin";
import {
  useAdminFormDialogClose,
  useAdminFormDialogGeneration,
} from "@/components/admin/admin-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AllowlistForm({ onSaved }: { onSaved?: () => void }) {
  const router = useRouter();
  const closeDialog = useAdminFormDialogClose();
  const dialogGeneration = useAdminFormDialogGeneration();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");

  function onSubmit(formData: FormData) {
    const started = dialogGeneration;
    startTransition(async () => {
      const result = await addBillingAllowlistAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setEmail("");
      toast.success("Email added.");
      onSaved?.();
      if (started != null) closeDialog?.(started);
      router.refresh();
    });
  }

  return (
    <form className="space-y-4" action={onSubmit}>
      <div className="space-y-1">
        <Label htmlFor="allowlist-email">Email</Label>
        <Input
          id="allowlist-email"
          name="email"
          type="email"
          required
          autoComplete="off"
          maxLength={200}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add email"}
      </Button>
    </form>
  );
}

export function RemoveAllowlistButton({ email }: { email: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() => {
        const formData = new FormData();
        formData.set("email", email);
        startTransition(async () => {
          const result = await removeBillingAllowlistAction(formData);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("Email removed.");
          router.refresh();
        });
      }}
    >
      Remove
    </Button>
  );
}
