"use client";

import { useOptimistic, useTransition } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { FavoriteKind } from "@/lib/favorites";
import { cn } from "@/lib/utils";
import { setFavoriteAction } from "@/services/favorite-actions";

export function FavoriteToggle({
  kind,
  targetId,
  initialFavorited,
  className,
}: {
  kind: FavoriteKind;
  targetId: string;
  initialFavorited: boolean;
  className?: string;
}) {
  const [, startTransition] = useTransition();
  const [favorited, setFavorited] = useOptimistic(initialFavorited);

  const label = favorited ? "Remover dos favoritos" : "Adicionar aos favoritos";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-pressed={favorited}
      title={label}
      className={cn(favorited ? "text-amber-500 hover:text-amber-600" : "text-muted-foreground", className)}
      onClick={() =>
        startTransition(async () => {
          const next = !favorited;
          setFavorited(next);
          const result = await setFavoriteAction(kind, targetId, next);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(next ? "Adicionado aos favoritos" : "Removido dos favoritos");
        })
      }
    >
      <Star className={cn("size-4", favorited && "fill-current")} />
    </Button>
  );
}

/** Shown while the favorite state loads: same size, so nothing shifts. */
export function FavoriteTogglePlaceholder({ className }: { className?: string }) {
  return (
    <Button type="button" variant="ghost" size="icon-sm" disabled aria-label="Favorito" className={cn("text-muted-foreground", className)}>
      <Star className="size-4" />
    </Button>
  );
}
