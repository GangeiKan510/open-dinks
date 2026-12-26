"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type AdminFormDialogApi = {
  generation: number;
  close: (generation: number) => void;
};

const AdminFormDialogContext = createContext<AdminFormDialogApi | null>(null);

export function useAdminFormDialogClose():
  ((generation: number) => void) | undefined {
  return useContext(AdminFormDialogContext)?.close;
}

export function useAdminFormDialogGeneration(): number | undefined {
  return useContext(AdminFormDialogContext)?.generation;
}

export function AdminFormDialog({
  trigger,
  title,
  description,
  children,
}: {
  trigger: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const generationRef = useRef(0);
  const [generation, setGeneration] = useState(0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          generationRef.current += 1;
          setGeneration(generationRef.current);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button">{trigger}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <AdminFormDialogContext.Provider
          value={{
            generation,
            close: (started) => {
              if (generationRef.current === started) setOpen(false);
            },
          }}
        >
          {open ? children : null}
        </AdminFormDialogContext.Provider>
      </DialogContent>
    </Dialog>
  );
}
