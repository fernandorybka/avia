import "server-only";

import { and, asc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { documentGenerations, projectFiles, projectGoals, projectLinks, projectMilestones, projects, templates } from "@/db/schema";
import { decryptFieldValue } from "@/lib/field-encryption";
import { ALERT_WINDOW_DAYS, PAST_ALERT_DAYS, activeAlerts, projectDeadlines, sortAlerts, type DeadlineAlert } from "@/lib/project-deadlines";
import { todayIso } from "@/lib/projects";
import { decryptCents, decryptOptional } from "@/services/project-services";
import { fetchGroupOrder, getTagColors } from "@/services/template-services";

/*
 * Reads for a project's Ficha. Callers must have passed requireOwnedProject /
 * requireProjectManager first; every query here is still scoped by project or owner.
 */

export type ProjectDetails = {
  lawOrCall: string | null;
  year: number | null;
  identifier: string | null;
  approvedCents: number | null;
  callUrl: string | null;
  proponentGenerationId: string | null;
  notes: string | null;
  endDate: string | null;
  tags: string[];
};

export type MilestoneView = { id: string; name: string; date: string };
export type GoalView = { id: string; text: string; done: boolean };
export type ProjectFileView = { id: string; name: string; sizeBytes: number; createdAt: string };
export type ProjectLinkView = { id: string; label: string; url: string };
export type PersonOption = { id: string; name: string; groupName: string | null };

export type ProjectSheetData = {
  details: ProjectDetails;
  milestones: MilestoneView[];
  goals: GoalView[];
  files: ProjectFileView[];
  links: ProjectLinkView[];
  people: PersonOption[];
  groupOrder: string[];
  tagSuggestions: string[];
  tagColors: Record<string, string>;
  today: string;
};

export function projectDetails(project: typeof projects.$inferSelect): ProjectDetails {
  return {
    lawOrCall: project.lawOrCall,
    year: project.year,
    identifier: project.identifier,
    approvedCents: project.approvedCents === null ? null : decryptCents(project.approvedCents),
    callUrl: project.callUrl,
    proponentGenerationId: project.proponentGenerationId,
    notes: decryptOptional(project.notes),
    endDate: project.endDate,
    tags: project.tags,
  };
}

/** Tags already used on the owner's projects and models, offered when tagging. */
async function ownerTags(ownerUserId: string): Promise<string[]> {
  const rows = await db.execute<{ tag: string }>(sql`
    select distinct tag from (
      select unnest(${projects.tags}) as tag from ${projects} where ${projects.ownerUserId} = ${ownerUserId}
      union
      select unnest(${templates.tags}) as tag from ${templates} where ${templates.userId} = ${ownerUserId}
    ) as all_tags
    order by tag
  `);
  return rows.rows.map((row) => row.tag);
}

export async function getProjectSheetData(project: typeof projects.$inferSelect): Promise<ProjectSheetData> {
  const [milestoneRows, goalRows, fileRows, linkRows, people, groupOrder, tagSuggestions, tagColors] = await Promise.all([
    db
      .select({ id: projectMilestones.id, name: projectMilestones.name, date: projectMilestones.date })
      .from(projectMilestones)
      .where(eq(projectMilestones.projectId, project.id))
      .orderBy(asc(projectMilestones.date), asc(projectMilestones.createdAt)),
    db
      .select()
      .from(projectGoals)
      .where(eq(projectGoals.projectId, project.id))
      .orderBy(asc(projectGoals.createdAt)),
    db
      .select()
      .from(projectFiles)
      .where(eq(projectFiles.projectId, project.id))
      .orderBy(asc(projectFiles.createdAt)),
    db
      .select()
      .from(projectLinks)
      .where(eq(projectLinks.projectId, project.id))
      .orderBy(asc(projectLinks.createdAt)),
    db
      .select({ id: documentGenerations.id, name: documentGenerations.name, groupName: documentGenerations.groupName })
      .from(documentGenerations)
      .where(eq(documentGenerations.userId, project.ownerUserId))
      .orderBy(asc(documentGenerations.name)),
    fetchGroupOrder(project.ownerUserId),
    ownerTags(project.ownerUserId),
    getTagColors(project.ownerUserId),
  ]);

  return {
    details: projectDetails(project),
    milestones: milestoneRows,
    // Open goals first, in the order they were written; done ones sink to the end
    goals: goalRows
      .map((row) => ({ id: row.id, text: decryptFieldValue(row.text), done: row.doneAt !== null, doneAt: row.doneAt?.getTime() ?? 0 }))
      .sort((a, b) => Number(a.done) - Number(b.done) || (a.done ? a.doneAt - b.doneAt : 0))
      .map(({ id, text, done }) => ({ id, text, done })),
    files: fileRows.map((row) => ({
      id: row.id,
      name: decryptFieldValue(row.name),
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt.toISOString(),
    })),
    links: linkRows.map((row) => ({ id: row.id, label: decryptFieldValue(row.label), url: decryptFieldValue(row.url) })),
    people,
    groupOrder,
    tagSuggestions,
    tagColors,
    today: todayIso(),
  };
}

/** The warnings of one project, most pressing first (for the pill in its header). */
export async function getProjectAlerts(projectId: string, endDate: string | null): Promise<DeadlineAlert[]> {
  const milestones = await db
    .select({ name: projectMilestones.name, date: projectMilestones.date })
    .from(projectMilestones)
    .where(eq(projectMilestones.projectId, projectId));
  return activeAlerts(projectDeadlines(endDate, milestones), todayIso());
}

export type UpcomingDeadline = DeadlineAlert & { projectName: string; projectSlug: string };

function isoDaysFrom(today: string, days: number): string {
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Every warning across the owner's projects, for the home page. */
export async function getUpcomingDeadlines(ownerUserId: string): Promise<UpcomingDeadline[]> {
  const today = todayIso();
  const from = isoDaysFrom(today, -PAST_ALERT_DAYS);
  const to = isoDaysFrom(today, ALERT_WINDOW_DAYS);

  const [endRows, milestoneRows] = await Promise.all([
    db
      .select({ name: projects.name, slug: projects.slug, endDate: projects.endDate })
      .from(projects)
      .where(and(eq(projects.ownerUserId, ownerUserId), isNotNull(projects.endDate), gte(projects.endDate, from), lte(projects.endDate, to))),
    db
      .select({ name: projectMilestones.name, date: projectMilestones.date, projectName: projects.name, projectSlug: projects.slug })
      .from(projectMilestones)
      .innerJoin(projects, eq(projects.id, projectMilestones.projectId))
      .where(
        and(
          inArray(projectMilestones.projectId, db.select({ id: projects.id }).from(projects).where(eq(projects.ownerUserId, ownerUserId))),
          gte(projectMilestones.date, from),
          lte(projectMilestones.date, to)
        )
      ),
  ]);

  const withProject = [
    ...endRows.map((row) => ({ deadlines: projectDeadlines(row.endDate, []), projectName: row.name, projectSlug: row.slug })),
    ...milestoneRows.map((row) => ({ deadlines: projectDeadlines(null, [row]), projectName: row.projectName, projectSlug: row.projectSlug })),
  ];

  return sortAlerts(
    withProject.flatMap(({ deadlines, projectName, projectSlug }) =>
      activeAlerts(deadlines, today).map((alert) => ({ ...alert, projectName, projectSlug }))
    )
  );
}
