import { requireProfile } from "@/lib/auth";
import { listActiveUsers } from "@/repositories/projects";
import { Card, PageHeader } from "@/components/ui/primitives";
import { ProjectForm } from "@/features/projects/forms";

export default async function NewProjectPage() {
  await requireProfile(["jefe"]);
  const supervisors = await listActiveUsers(["supervisor", "jefe"]);
  return (
    <>
      <PageHeader title="Nuevo proyecto" />
      <Card className="max-w-3xl"><ProjectForm supervisors={supervisors} /></Card>
    </>
  );
}
