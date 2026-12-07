import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import type { FavoriteKind } from "@/lib/favorites";
import { isFavorite } from "@/services/favorite-services";
import { FavoriteToggle, FavoriteTogglePlaceholder } from "./FavoriteToggle";

/**
 * Star that pins `targetId` to the home page. Drop it on any page of a kind listed in
 * lib/favorites.ts; it streams in on its own and never holds up the page.
 */
export function FavoriteButton(props: { kind: FavoriteKind; targetId: string; className?: string }) {
  return (
    <Suspense fallback={<FavoriteTogglePlaceholder className={props.className} />}>
      <FavoriteButtonLoader {...props} />
    </Suspense>
  );
}

async function FavoriteButtonLoader({ kind, targetId, className }: { kind: FavoriteKind; targetId: string; className?: string }) {
  const { userId } = await auth();
  if (!userId) return null;
  let favorited: boolean;
  try {
    favorited = await isFavorite(userId, kind, targetId);
  } catch (error) {
    // A star that fails to load must not break the page: log the real cause (Drizzle hides it
    // behind "Failed query") and render the toggle as not favorited.
    console.warn("[favorites] isFavorite failed:", (error as { cause?: unknown })?.cause ?? error);
    favorited = false;
  }
  return <FavoriteToggle kind={kind} targetId={targetId} initialFavorited={favorited} className={className} />;
}
