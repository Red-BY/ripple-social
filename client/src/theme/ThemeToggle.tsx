import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { nextThemePreference, type ThemePreference } from "@/lib/theme";
import { useTheme } from "./ThemeProvider";

const ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<ThemePreference, unknown>;
const LABELS: Record<ThemePreference, string> = { system: "System theme", light: "Light theme", dark: "Dark theme" };

/** Cycles the theme preference: system, light, dark. */
export function ThemeToggle({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme();
  const Icon = ICONS[preference];
  const next = nextThemePreference(preference);
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={`${LABELS[preference]}; switch to ${LABELS[next].toLowerCase()}`}
      title={LABELS[preference]}
      onClick={() => setPreference(next)}
    >
      <Icon />
    </Button>
  );
}
