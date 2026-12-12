import Link from "next/link";
import { ChevronRight, FileText, FolderKanban, Star, type LucideIcon } from "lucide-react";
import { FAVORITE_KIND_LABELS, type FavoriteKind, type ResolvedFavorite } from "@/lib/favorites";

const KIND_ICONS: Record<FavoriteKind, LucideIcon> = {
  template: FileText,
  project: FolderKanban,
  "project-template": FileText,
};

/** First block of the home page: straight links to what the person pinned. Hidden when empty. */
export function FavoritesSection({ favorites }: { favorites: ResolvedFavorite[] }) {
  if (favorites.length === 0) return null;

  return (
    <section aria-labelledby="home-favorites" className="space-y-3">
      <h2 id="home-favorites" className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        <Star className="size-3.5 fill-amber-500 text-amber-500" aria-hidden />
        Favoritos
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {favorites.map((favorite) => {
          const Icon = KIND_ICONS[favorite.kind];
          return (
            <li key={`${favorite.kind}:${favorite.targetId}`}>
              <Link
                href={favorite.href}
                className="group flex items-center gap-3 rounded-xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{favorite.title}</span>
                  <span className="block text-xs text-muted-foreground">{FAVORITE_KIND_LABELS[favorite.kind]}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
