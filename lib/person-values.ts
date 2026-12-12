/**
 * A person's values shown from the page's memory are checked against the database
 * in the background; these are the fields to bring up to date. Fields the person
 * filling the form already edited are left alone: what they typed wins.
 */
export function staleFieldUpdates(
  fieldKeys: string[],
  shown: Record<string, string>,
  fresh: Record<string, string>,
  edited: ReadonlySet<string>,
): Record<string, string> {
  const updates: Record<string, string> = {};
  for (const key of fieldKeys) {
    if (!edited.has(key) && shown[key] !== fresh[key]) updates[key] = fresh[key];
  }
  return updates;
}
