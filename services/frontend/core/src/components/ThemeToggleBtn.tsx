import React from "react";
import { MoonIcon, SunIcon } from "./icons";

interface Props {
  theme: string;
  onToggle: () => void;
}

export const ThemeToggleBtn = ({ theme, onToggle }: Props) => (
  <button
    type="button"
    className="theme-toggle-btn"
    onClick={onToggle}
    aria-label="Toggle theme"
    title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
  >
    {theme === "dark" ? <SunIcon /> : <MoonIcon />}
  </button>
);
