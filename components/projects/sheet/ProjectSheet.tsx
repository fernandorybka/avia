"use client";

import { TagColorsProvider } from "@/components/TagColors";
import type { ProjectSheetData } from "@/services/project-sheet-services";
import { SheetDeadlines } from "./SheetDeadlines";
import { SheetDetails } from "./SheetDetails";
import { SheetFiles } from "./SheetFiles";
import { SheetGoals } from "./SheetGoals";
import { SheetLinks } from "./SheetLinks";
import { SheetCollapseProvider } from "./shared";
import type { SheetSectionKey } from "@/lib/project-sheet-sections";

export function ProjectSheet({
  projectId,
  data,
  collapsed,
}: {
  projectId: string;
  data: ProjectSheetData;
  /** Blocks closed last time, from the cookie. */
  collapsed: SheetSectionKey[];
}) {
  return (
    <SheetCollapseProvider initial={collapsed}>
      <TagColorsProvider initialColors={data.tagColors}>
        <div className="space-y-5">
          <SheetDetails projectId={projectId} data={data} />
          <SheetDeadlines projectId={projectId} data={data} />
          <SheetGoals projectId={projectId} goals={data.goals} />
          <SheetFiles projectId={projectId} files={data.files} />
          <SheetLinks projectId={projectId} links={data.links} />
        </div>
      </TagColorsProvider>
    </SheetCollapseProvider>
  );
}
