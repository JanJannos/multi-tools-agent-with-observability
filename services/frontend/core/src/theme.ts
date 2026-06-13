import { useState, useEffect, useCallback } from "react";

export interface UiConfig {
  theme: string;
  themeStorageKey: string;
  taskDeadlineMs: number;
}

declare global {
  interface Window { __UI_CONFIG__: UiConfig }
}

export const getUiConfig = (): UiConfig =>
  window.__UI_CONFIG__ ?? { theme: "light", themeStorageKey: "theme" };

export const useTheme = () => {
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const { themeStorageKey, theme: defaultTheme } = getUiConfig();
    const saved = localStorage.getItem(themeStorageKey) as "dark" | "light" | null;
    if (saved === "dark" || saved === "light") return saved;
    return (document.documentElement.getAttribute("data-theme") as "dark" | "light") ?? defaultTheme as "dark" | "light";
  });

  useEffect(() => {
    const { themeStorageKey } = getUiConfig();
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(themeStorageKey, theme);
  }, [theme]);

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);
  return { theme, toggle };
};
