/*
 * Deadlines of a project: its "Fim do projeto" (which sets the status) and free milestones
 * (only warned about). Dates are YYYY-MM-DD in São Paulo, compared as calendar days.
 */

export const END_MILESTONE_NAME = "Fim do projeto";

/** Warn from this many days before a deadline... */
export const ALERT_WINDOW_DAYS = 30;
/** ...and keep a "venceu" note this many days after it. */
export const PAST_ALERT_DAYS = 7;

export type Deadline = { name: string; date: string; isEnd: boolean };

/** 30 → 16 neutral, 15 → 8 amber, 7 → 2 red, 1 and 0 the strongest, past grey. */
export type AlertLevel = "soon" | "near" | "close" | "imminent" | "past";

export type DeadlineAlert = Deadline & { days: number; level: AlertLevel; text: string };

export type ProjectStatus = "sem_data" | "em_andamento" | "terminando" | "encerrado";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  sem_data: "Sem data de fim",
  em_andamento: "Em andamento",
  terminando: "Terminando",
  encerrado: "Encerrado",
};

function dayNumber(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** Calendar days from `today` to `date`: negative once it has passed. */
export function daysUntil(date: string, today: string): number {
  return Math.round(dayNumber(date) - dayNumber(today));
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** The warning for one deadline, or null when it is too far ahead or long past. */
export function deadlineAlert(deadline: Deadline, today: string): DeadlineAlert | null {
  const days = daysUntil(deadline.date, today);
  if (days > ALERT_WINDOW_DAYS || days < -PAST_ALERT_DAYS) return null;

  if (days < 0) {
    const ago = -days;
    return { ...deadline, days, level: "past", text: `${deadline.name} venceu há ${ago} ${plural(ago, "dia", "dias")}` };
  }
  if (days === 0) return { ...deadline, days, level: "imminent", text: `Hoje: ${deadline.name}` };
  if (days === 1) return { ...deadline, days, level: "imminent", text: `Amanhã: ${deadline.name}` };

  const level: AlertLevel = days <= 7 ? "close" : days <= 15 ? "near" : "soon";
  return { ...deadline, days, level, text: `Faltam ${days} dias para ${deadline.name}` };
}

/** Every deadline of a project, the end one included when it is set. */
export function projectDeadlines(endDate: string | null, milestones: { name: string; date: string }[]): Deadline[] {
  const deadlines: Deadline[] = milestones.map((milestone) => ({ name: milestone.name, date: milestone.date, isEnd: false }));
  if (endDate) deadlines.push({ name: END_MILESTONE_NAME, date: endDate, isEnd: true });
  return deadlines;
}

/**
 * Warnings to show, most pressing first: upcoming ones by date, then the ones that
 * just passed (most recent first), so a missed deadline never hides a coming one.
 */
export function activeAlerts(deadlines: Deadline[], today: string): DeadlineAlert[] {
  return sortAlerts(
    deadlines.map((deadline) => deadlineAlert(deadline, today)).filter((alert): alert is DeadlineAlert => alert !== null)
  );
}

export function sortAlerts<T extends { days: number }>(alerts: T[]): T[] {
  const upcoming = alerts.filter((alert) => alert.days >= 0).sort((a, b) => a.days - b.days);
  const past = alerts.filter((alert) => alert.days < 0).sort((a, b) => b.days - a.days);
  return [...upcoming, ...past];
}

export function projectStatus(endDate: string | null, today: string): ProjectStatus {
  if (!endDate) return "sem_data";
  const days = daysUntil(endDate, today);
  if (days < 0) return "encerrado";
  if (days <= ALERT_WINDOW_DAYS) return "terminando";
  return "em_andamento";
}
