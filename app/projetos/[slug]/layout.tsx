import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import { ProjectAlertPill } from "@/components/projects/ProjectAlertPill";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { ProjectShellSkeleton } from "@/components/projects/ProjectSkeletons";
import { requireOwnedProjectBySlugForRender } from "@/lib/project-guard";
import { isUuid } from "@/lib/slug";

export default function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<ProjectShellSkeleton />}>
      <OwnedProjectShell params={params}>{children}</OwnedProjectShell>
    </Suspense>
  );
}

async function OwnedProjectShell({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // An old /projetos/<uuid> link: the page redirects it to the slug URL, keeping the tab
  if (isUuid(slug)) return children;

  const access = await requireOwnedProjectBySlugForRender(slug).catch(() => null);
  if (!access) {
    notFound();
  }

  return (
    <>
      <ProjectHeader
        projectId={access.project.id}
        slug={access.project.slug}
        name={access.project.name}
        actions={<FavoriteButton kind="project" targetId={access.project.id} />}
        alert={
          <Suspense fallback={null}>
            <ProjectAlertPill projectId={access.project.id} slug={access.project.slug} endDate={access.project.endDate} />
          </Suspense>
        }
      />
      {children}
    </>
  );
}
