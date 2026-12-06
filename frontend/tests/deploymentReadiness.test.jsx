import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { resolveWorkflowMode } from "@/features/inventory/inventory-workflow.provider";

describe("Production Deployment Readiness — Frontend", () => {
  it("forces real API mode in production even when demo mode is requested", () => {
    expect(resolveWorkflowMode("demo", true)).toBe("real");
    expect(resolveWorkflowMode("real", true)).toBe("real");
    expect(resolveWorkflowMode("demo", false)).toBe("demo");
    expect(resolveWorkflowMode("real", false)).toBe("real");
  });

  it("provides valid Vercel SPA fallback rewrite in frontend/vercel.json", () => {
    const vercelPath = path.resolve(process.cwd(), "vercel.json");
    expect(fs.existsSync(vercelPath)).toBe(true);
    const config = JSON.parse(fs.readFileSync(vercelPath, "utf8"));
    expect(config.rewrites).toEqual([
      {
        source: "/(.*)",
        destination: "/index.html",
      },
    ]);
  });
});
