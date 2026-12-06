import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  ENV_WORKFLOW_MODE,
  resolveWorkflowMode,
} from "@/features/inventory/inventory-workflow.provider";

const THEME_MODES = new Set(["light", "dark", "system"]);

export function resolveTheme(theme) {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function applyThemeToDocument(theme) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(theme);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
}

export const useUiStore = create(
  persist(
    (set, get) => ({
      sidebarCollapsed: false,
      theme: "light",
      workflowMode: resolveWorkflowMode(ENV_WORKFLOW_MODE),

      setWorkflowMode: (nextMode) =>
        set({ workflowMode: resolveWorkflowMode(nextMode) }),

      setSidebarCollapsed: (collapsed) =>
        set({ sidebarCollapsed: Boolean(collapsed) }),

      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      setTheme: (nextTheme) => {
        const theme = THEME_MODES.has(nextTheme) ? nextTheme : "light";
        applyThemeToDocument(theme);
        set({ theme });
      },

      toggleTheme: () => {
        const currentResolved = resolveTheme(get().theme);
        const nextTheme = currentResolved === "dark" ? "light" : "dark";
        applyThemeToDocument(nextTheme);
        set({ theme: nextTheme });
      },

      syncTheme: () => {
        applyThemeToDocument(get().theme);
      },
    }),
    {
      name: "nexora-ui-preferences",
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        theme: state.theme,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.workflowMode = resolveWorkflowMode(state.workflowMode);
          applyThemeToDocument(state.theme);
        }
      },
    }
  )
);
