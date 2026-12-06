import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

dotenv.config({ path: "../.env" });

const migratorUrl = process.env.DATABASE_URL_MIGRATOR?.trim();

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  ...(migratorUrl
    ? {
        datasource: {
          url: migratorUrl,
        },
      }
    : {}),
});