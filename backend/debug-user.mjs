import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../../../.env', import.meta.url));
dotenv.config({ path: envPath });

// Try using the MIGRATOR URL instead
const migratorUrl = process.env.DATABASE_URL_MIGRATOR;
console.log('Using migrator URL:', migratorUrl ? 'yes' : 'no');

const adapter = new PrismaPg({ connectionString: migratorUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: 'firomsa.girma97@gmail.com' },
    include: { role: true }
  });
  if (user) {
    console.log('User found:', { id: user.id, email: user.email, isActive: user.isActive, role: user.role?.name });
  } else {
    console.log('User NOT found');
  }
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });