"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NewProjectWizard } from "./new-project-wizard";

export function NewProjectDialog({ clients = [], servers = [] }: { clients?: { id: string; name: string }[]; servers?: { id: string; name: string; host: string }[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const open = params.get("nuevo") === "1";
  return (
    <Dialog
      open={open || undefined}
      onOpenChange={(v) => {
        if (!v && open) router.replace("/proyectos");
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus /> Nuevo proyecto
        </Button>
      </DialogTrigger>
      <DialogContent title="Nuevo proyecto" description="Cada proyecto tiene su hub con tareas, facturas, repo, archivos y más." className="max-w-2xl">
        <NewProjectWizard clients={clients} servers={servers} />
      </DialogContent>
    </Dialog>
  );
}
