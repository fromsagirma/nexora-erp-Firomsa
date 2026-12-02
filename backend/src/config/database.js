
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { setPrismaClient } from "../services/inventory.service.js";

// Load the appropriate env file (.env.test under Jest, root .env otherwise).
const isTestEnv = process.env.NODE_ENV === "test";
const envPath = fileURLToPath(
  new URL(isTestEnv ? "../../../.env.test" : "../../../.env", import.meta.url)
);
dotenv.config({ path: envPath });

const connectionString = isTestEnv
  ? process.env.DATABASE_URL_TEST
  : process.env.DATABASE_URL_APP;

if (!connectionString) {
  throw new Error(
    isTestEnv
      ? "DATABASE_URL_TEST is missing from .env.test."
      : "DATABASE_URL_APP is missing from the root .env file."
  );
}

// Use the restricted application database account.
const adapter = new PrismaPg({
  connectionString,
});

// Create one shared Prisma Client instance.
export const prisma = new PrismaClient({ adapter });

// Initialize the inventory service with the production Prisma client
setPrismaClient(prisma);
