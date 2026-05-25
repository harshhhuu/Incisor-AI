import { IncidentDetailPage } from "@/components/incidents/IncidentDetailPage";

export default function Page({ params }: { params: { id: string } }) {
  return <IncidentDetailPage id={params.id} />;
}
