import "server-only";

import { deleteTemplateFromR2, getR2KeyFromPointer } from "@/lib/r2";

/** Deletes project files (budget spreadsheets, Ficha attachments) from R2; a failure is logged, never thrown. */
export async function deleteProjectR2Files(storageKeys: string[]): Promise<void> {
  await Promise.all(
    storageKeys.map(async (storageKey) => {
      try {
        await deleteTemplateFromR2(getR2KeyFromPointer(storageKey));
      } catch {
        console.error("[projects] could not delete a file from R2");
      }
    })
  );
}
