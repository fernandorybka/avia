import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projectFiles } from "@/db/schema";
import { decryptBuffer, decryptFieldValue } from "@/lib/field-encryption";
import { requireOwnedProject } from "@/lib/project-guard";
import { downloadFilename } from "@/lib/project-files";
import { getR2KeyFromPointer, getTemplateBufferFromR2 } from "@/lib/r2";

/**
 * Downloads a file attached to a project's Ficha. Always as an attachment with a generic
 * type: an uploaded .html or .svg opened inline on this domain could run script.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const { id, fileId } = await params;
  const access = await requireOwnedProject(id).catch(() => null);
  if (!access || !/^[0-9a-f-]{36}$/i.test(fileId)) {
    return new Response("Not found", { status: 404 });
  }

  const [file] = await db
    .select({ name: projectFiles.name, originalFilename: projectFiles.originalFilename, storageKey: projectFiles.storageKey })
    .from(projectFiles)
    .where(and(eq(projectFiles.id, fileId), eq(projectFiles.projectId, access.project.id)))
    .limit(1);
  if (!file) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const content = decryptBuffer(await getTemplateBufferFromR2(getR2KeyFromPointer(file.storageKey)));
    const filename = downloadFilename(decryptFieldValue(file.name), decryptFieldValue(file.originalFilename));
    const asciiFallback = filename.normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "") || "arquivo";

    return new Response(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    console.error("[projects] file download failed");
    return new Response("Não foi possível baixar o arquivo.", { status: 500 });
  }
}
