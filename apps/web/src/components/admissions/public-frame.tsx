"use client";
import * as React from "react";
import { ErrorNote, Loading } from "@/components/ui/feedback";
import { SiteFooter, SiteHeader } from "@/components/admissions/site-chrome";
import { publicApi, type PublicSite } from "@/lib/admissions";

/** Loads a school's public site and wraps a page in its header, footer and accent colour. */
export function PublicFrame({ slug, children }: { slug: string; children: (site: PublicSite, accent: string) => React.ReactNode }) {
  const [site, setSite] = React.useState<PublicSite | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    publicApi<PublicSite>(`schools/${slug}`).then(setSite, (e: Error) => setError(e.message));
  }, [slug]);
  if (error) return <div className="mx-auto max-w-lg p-6"><ErrorNote>{error}</ErrorNote></div>;
  if (!site) return <Loading />;
  const accent = site.site.accentColor ?? "#0b78c2";
  return (
    <div style={{ ["--accent" as string]: accent }} className="flex min-h-screen flex-col bg-canvas">
      <SiteHeader school={site.school} logoUrl={site.site.logoUrl} admissionsOpen={site.admissions.open} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children(site, accent)}</main>
      <SiteFooter school={site.school} slug={site.school.slug} />
    </div>
  );
}
