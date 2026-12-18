import { GitBranch } from "lucide-react";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";

export function ConnectGithub() {
  return (
    <EmptyState
      icon={GitBranch}
      title="Da acceso a tus repositorios"
      description="Matrix pedirá permiso de lectura y escritura de repos y workflows en tu cuenta de GitHub. El token se guarda cifrado."
      action={
        <Button asChild>
          <a href="/api/connect/github">Conectar GitHub</a>
        </Button>
      }
    />
  );
}
