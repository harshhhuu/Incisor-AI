import { IncidentDetailPage } from "@/components/incidents/IncidentDetailPage";

export function generateStaticParams() {
  return [
    { id: "inc_checkout_502" },
    { id: "inc_auth_latency" },
    { id: "inc_ingest_queue" },
    { id: "inc_rate_limiter" },
    { id: "inc_billing_sync" },
    { id: "inc_db_cluster" },
  ];
}

export default function Page({ params }: { params: { id: string } }) {
  return <IncidentDetailPage id={params.id} />;
}
