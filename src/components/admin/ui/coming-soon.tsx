import { Hourglass } from "lucide-react";
import { EmptyState } from "./empty-state";
import { PageHeader } from "./page-header";

/** Marcador temporal de secciones en construcción (ADMIN-B lo reemplaza por la página real). */
export function ComingSoon({ title, eyebrow }: { title: string; eyebrow?: string }) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} />
      <div className="rounded-[3px] border border-line bg-ivory">
        <EmptyState icon={Hourglass} title="Próximamente" description="Esta sección se está terminando de construir." />
      </div>
    </>
  );
}
