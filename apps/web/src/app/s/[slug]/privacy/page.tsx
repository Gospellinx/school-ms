"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { PublicFrame } from "@/components/admissions/public-frame";
import { Card } from "@/components/ui/card";
import { publicApi } from "@/lib/admissions";
import { PURPOSE_TITLE } from "@/lib/privacy";

interface Notice { school: { name: string; address: string | null; email: string | null; phone: string | null }; version: string; purposes: Record<string, string> }

export default function PrivacyNotice() {
  const { slug } = useParams<{ slug: string }>();
  const [n, setN] = React.useState<Notice | null>(null);
  React.useEffect(() => { publicApi<Notice>(`schools/${slug}/privacy`).then(setN, () => undefined); }, [slug]);
  return (
    <PublicFrame slug={slug}>
      {(site) => (
        <Card className="mx-auto max-w-3xl">
          <article className="grid gap-4 text-[15px] leading-relaxed">
            <h1 className="text-3xl font-bold tracking-tight">Privacy notice</h1>
            <p className="text-sm text-muted">Version {n?.version ?? "…"} · {site.school.name}</p>
            <p>{site.school.name} (“the school”) collects and uses information about pupils, parents, guardians, applicants and staff to run the school. We follow the Nigeria Data Protection Act 2023 (NDPA). The school is the data controller. LearnPeak runs the software for the school as a data processor and does not sell or share your data.</p>
            <h2 className="text-xl font-bold">What we hold</h2>
            <p>Names, dates of birth, class, admission number, results, attendance, fees and payments, and parents’ phone numbers and email addresses. Applicants also give previous school details. Job applicants give contact details and a CV.</p>
            <h2 className="text-xl font-bold">Why we use it, and what you choose</h2>
            <ul className="grid gap-3">
              {Object.entries(n?.purposes ?? {}).map(([k, text]) => (
                <li key={k} className="rounded-2xl bg-canvas/70 p-4"><p className="font-semibold">{PURPOSE_TITLE[k] ?? k}{k === "data_processing" ? " (needed to run the school)" : " (optional)"}</p><p className="text-muted">{text}</p></li>
              ))}
            </ul>
            <h2 className="text-xl font-bold">How long we keep it</h2>
            <p>Academic records are kept while a child is at the school and for as long as the law and exam bodies require after they leave. Applications that do not lead to a place, and CVs, are deleted after one year.</p>
            <h2 className="text-xl font-bold">Your rights</h2>
            <p>You can ask for a copy of your family’s data, ask us to correct it, ask us to delete what we do not need to keep, and change your choices at any time. Parents can do all of this from the Privacy page in the parent app, or by contacting the school. We answer within 30 days. You can also complain to the Nigeria Data Protection Commission (NDPC).</p>
            <h2 className="text-xl font-bold">Contact</h2>
            <p>{[n?.school.address, n?.school.phone, n?.school.email].filter(Boolean).join(" · ") || site.school.name}</p>
          </article>
        </Card>
      )}
    </PublicFrame>
  );
}
