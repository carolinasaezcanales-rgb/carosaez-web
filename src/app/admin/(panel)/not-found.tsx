import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/admin/ui/empty-state";

export default function PanelNotFound() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <EmptyState
        icon={SearchX}
        title="No encontramos lo que buscas"
        description="Puede que el registro ya no exista o que el enlace esté incompleto."
        action={<ButtonLink href="/admin" variant="outline" size="sm">Volver al panel</ButtonLink>}
      />
    </div>
  );
}
