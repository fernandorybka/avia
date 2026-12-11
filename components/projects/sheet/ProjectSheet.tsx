"use client";

import { TagColorsProvider } from "@/components/TagColors";
import type { ProjectSheetData } from "@/services/project-sheet-services";
import { SheetDeadlines } from "./SheetDeadlines";
import { SheetDetails } from "./SheetDetails";
import { SheetFiles } from "./SheetFiles";
import { SheetGoals } from "./SheetGoals";
import { SheetLinks } from "./SheetLinks";

export function ProjectSheet({ projectId, data }: { projectId: string; data: ProjectSheetData }) {
  return (
    <TagColorsProvider initialColors={data.tagColors}>
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="space-y-5">
          <SheetDetails projectId={projectId} data={data} />
          <SheetFiles projectId={projectId} files={data.files} />
          <SheetLinks projectId={projectId} links={data.links} />
        </div>
        <div className="space-y-5">
          <SheetDeadlines projectId={projectId} data={data} />
          <SheetGoals projectId={projectId} goals={data.goals} />
        </div>
      </div>
    </TagColorsProvider>
  );
}
