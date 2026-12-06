import { describe, it, expect, beforeAll, afterEach } from "@jest/globals";
import request from "supertest";
import { cleanupPrisma } from "./setup.js";
import { hashPassword } from "../src/utils/password.js";
import app, { resolveCorsOrigins } from "../src/app.js";

describe("Production Deployment Readiness Controls", () => {
  let adminToken;
  let salesToken;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeAll(async () => {
    const [adminRole, salesRole] = await Promise.all([
      cleanupPrisma.role.findUnique({ where: { name: "Admin" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Sales" } }),
    ]);

    const passwordHash = await hashPassword("DeployTestPass#2026");

    const [adminUser, salesUser] = await Promise.all([
      cleanupPrisma.user.upsert({
        where: { email: "deploy-admin@nexora.test" },
        update: { passwordHash, isActive: true, roleId: adminRole.id },
        create: {
          fullName: "Deploy Admin",
          email: "deploy-admin@nexora.test",
          passwordHash,
          roleId: adminRole.id,
        },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "deploy-sales@nexora.test" },
        update: { passwordHash, isActive: true, roleId: salesRole.id },
        create: {
          fullName: "Deploy Sales",
          email: "deploy-sales@nexora.test",
          passwordHash,
          roleId: salesRole.id,
        },
      }),
    ]);

    const [aRes, sRes] = await Promise.all([
      request(app).post("/api/auth/login").send({ email: adminUser.email, password: "DeployTestPass#2026" }),
      request(app).post("/api/auth/login").send({ email: salesUser.email, password: "DeployTestPass#2026" }),
    ]);

    adminToken = aRes.body.data.accessToken;
    salesToken = sRes.body.data.accessToken;
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe("resolveCorsOrigins", () => {
    it("fails safely in production when CORS_ORIGIN is missing, empty, wildcard, localhost, or invalid", () => {
      expect(() => resolveCorsOrigins({ nodeEnv: "production", corsOriginRaw: "" })).toThrow();
      expect(() => resolveCorsOrigins({ nodeEnv: "production", corsOriginRaw: "   " })).toThrow();
      expect(() => resolveCorsOrigins({ nodeEnv: "production", corsOriginRaw: "*" })).toThrow();
      expect(() =>
        resolveCorsOrigins({ nodeEnv: "production", corsOriginRaw: "http://localhost:5173" })
      ).toThrow();
      expect(() =>
        resolveCorsOrigins({ nodeEnv: "production", corsOriginRaw: "not-a-valid-url" })
      ).toThrow();
    });

    it("parses comma-separated HTTPS origins in production", () => {
      expect(
        resolveCorsOrigins({
          nodeEnv: "production",
          corsOriginRaw: "https://nexora.vercel.app, https://staging-nexora.vercel.app/",
        })
      ).toEqual(["https://nexora.vercel.app", "https://staging-nexora.vercel.app"]);
    });

    it("falls back to localhost:5173 in non-production", () => {
      expect(resolveCorsOrigins({ nodeEnv: "development", corsOriginRaw: "" })).toEqual([
        "http://localhost:5173",
      ]);
    });
  });

  describe("Express proxy trust and health checks", () => {
    it("configures trust proxy = 1 for Render edge proxy and handles X-Forwarded-For cleanly", async () => {
      expect(app.get("trust proxy")).toBe(1);

      const res = await request(app)
        .get("/api/health")
        .set("X-Forwarded-For", "1.2.3.4, 198.51.100.42");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("returns 200 from /api/health/db when PostgreSQL is reachable", async () => {
      const res = await request(app).get("/api/health/db");
      expect(res.status).toBe(200);
      expect(res.body.database).toBe("connected");
    });
  });

  describe("Swagger / OpenAPI protection", () => {
    it("allows public /api/docs.json in non-production", async () => {
      process.env.NODE_ENV = "development";
      const res = await request(app).get("/api/docs.json");
      expect(res.status).toBe(200);
      expect(res.body.openapi).toBe("3.0.3");
    });

    it("protects /api/docs and /api/docs.json in production (401 unauth, 403 non-admin, 200 Admin)", async () => {
      process.env.NODE_ENV = "production";

      const unauthJson = await request(app).get("/api/docs.json");
      expect(unauthJson.status).toBe(401);

      const unauthUi = await request(app).get("/api/docs/");
      expect(unauthUi.status).toBe(401);

      const salesJson = await request(app)
        .get("/api/docs.json")
        .set("Authorization", `Bearer ${salesToken}`);
      expect(salesJson.status).toBe(403);

      const salesUi = await request(app)
        .get("/api/docs/")
        .set("Authorization", `Bearer ${salesToken}`);
      expect(salesUi.status).toBe(403);

      const adminJson = await request(app)
        .get("/api/docs.json")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminJson.status).toBe(200);

      const adminUi = await request(app)
        .get("/api/docs/")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminUi.status).toBe(200);
    });
  });
});
