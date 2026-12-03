"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { favorites } from "@/db/schema";
import { isFavoriteKind, isValidTargetId } from "@/lib/favorites";
import { canFavorite } from "@/services/favorite-services";

export type SetFavoriteResult = { ok: true; favorited: boolean } | { ok: false; error: string };

/** Adds or removes a favorite. Adding checks the person can open the target; removing never needs to. */
export async function setFavoriteAction(kind: unknown, targetId: unknown, favorited: boolean): Promise<SetFavoriteResult> {
  const { userId } = await auth();
  if (!userId || !isFavoriteKind(kind) || !isValidTargetId(targetId)) {
    return { ok: false, error: "Não foi possível atualizar o favorito." };
  }

  try {
    if (favorited) {
      if (!(await canFavorite(userId, kind, targetId))) {
        return { ok: false, error: "Não foi possível atualizar o favorito." };
      }
      await db.insert(favorites).values({ userId, kind, targetId }).onConflictDoNothing();
    } else {
      await db
        .delete(favorites)
        .where(and(eq(favorites.userId, userId), eq(favorites.kind, kind), eq(favorites.targetId, targetId)));
    }
  } catch {
    console.error("[favorites] setFavorite failed");
    return { ok: false, error: "Não foi possível atualizar o favorito. Tente de novo." };
  }

  revalidatePath("/");
  return { ok: true, favorited };
}
