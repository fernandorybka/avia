"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, HelpCircle, PackageOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { WorkflowInfographic } from "./WorkflowInfographic";

/**
 * For people who already have models: the 3-step walkthrough stays one click away, closed,
 * instead of pushing their list down. The walkthrough itself links to /ajuda.
 */
export function TemplatesHowTo() {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="modelos-como-funciona"
          onClick={() => setOpen((value) => !value)}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-primary",
            open && "text-primary"
          )}
        >
          <HelpCircle className="w-4 h-4" />
          Como funciona
          <ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
        </button>
        <Link href="/modelos-prontos" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary">
          <PackageOpen className="w-4 h-4" />
          Ver Modelos Prontos
        </Link>
      </div>
      {open && (
        <div id="modelos-como-funciona">
          <WorkflowInfographic />
        </div>
      )}
    </div>
  );
}
