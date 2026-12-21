import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { prisma } from "@krikbuzz/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@krikbuzz.live";
  const adminPassword = process.env.ADMIN_PASSWORD || "AdminPassword123!";
  const fanEmail = process.env.FAN_EMAIL || "fan@krikbuzz.live";
  const fanPassword = process.env.FAN_PASSWORD || "FanPassword123!";

  const adminHash = await bcrypt.hash(adminPassword, 12);
  const fanHash = await bcrypt.hash(fanPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: "ADMIN", passwordHash: adminHash },
    create: {
      email: adminEmail,
      username: "krikbuzz_admin",
      displayName: "Krikbuzz Admin",
      role: "ADMIN",
      passwordHash: adminHash,
      preferences: { create: { onboardingCompleted: true } },
    },
  });

  await prisma.user.upsert({
    where: { email: fanEmail },
    update: { role: "FAN", passwordHash: fanHash },
    create: {
      email: fanEmail,
      username: "cricket_fan",
      displayName: "Cricket Fan",
      role: "FAN",
      passwordHash: fanHash,
      preferences: { create: { onboardingCompleted: true } },
    },
  });

  console.log("Seeded admin and fan accounts:", { adminEmail, fanEmail });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
