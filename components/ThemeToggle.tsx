"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const subscribeNothing = () => () => {};

export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  // Avoid hydration mismatch: false on the server and during hydration, true afterwards
  const mounted = React.useSyncExternalStore(subscribeNothing, () => true, () => false);

  if (!mounted) {
    return (
      <div className="flex items-center space-x-2 opacity-0">
        <Switch disabled />
        <Label className="sr-only">Toggle theme</Label>
      </div>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <div className="flex items-center space-x-2">
      <Sun className="h-4 w-4 text-muted-foreground" />
      <Switch
        id="theme-toggle"
        checked={isDark}
        onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
        aria-label="Alternar tema"
      />
      <Moon className="h-4 w-4 text-muted-foreground" />
    </div>
  );
}
