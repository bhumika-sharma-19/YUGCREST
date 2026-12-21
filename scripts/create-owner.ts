import { randomBytes } from "node:crypto";
import dotenv from "dotenv";
import { stdin as input, stdout as output } from "node:process";
import readline from "node:readline/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { z } from "zod";
import { PrismaClient } from "../src/generated/prisma/client";
import { emailSchema, nonEmptyString, parseInput } from "../src/lib/validation";

dotenv.config({ path: [".env.local", ".env"] });

const ownerBootstrapSchema = z.object({
  name: nonEmptyString("Full name", 120),
  email: emailSchema,
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

async function promptForInputs() {
  const rl = readline.createInterface({ input, output });
  try {
    const name =
      process.env.OWNER_NAME ?? (await rl.question("Owner full name: "));
    const email =
      process.env.OWNER_EMAIL ?? (await rl.question("Owner work email: "));
    const password =
      process.env.OWNER_PASSWORD ??
      (await rl.question("Owner password (min 8 chars): "));
    return { name, email, password };
  } finally {
    rl.close();
  }
}

async function ensureNeonAuthAccount(params: {
  baseUrl: string;
  origin: string;
  name: string;
  email: string;
  password: string;
}): Promise<string> {
  const signUpRes = await fetch(`${params.baseUrl}/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: params.origin,
    },
    body: JSON.stringify({
      name: params.name,
      email: params.email,
      password: params.password,
    }),
  });

  if (signUpRes.ok) {
    const json = (await signUpRes.json()) as { user?: { id?: string } };
    if (json.user?.id) {
      return json.user.id;
    }
  }

  // If the account already exists in Neon Auth, verify password via sign-in to resolve ID.
  const signInRes = await fetch(`${params.baseUrl}/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: params.origin,
    },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
    }),
  });

  if (!signInRes.ok) {
    const errText = await signInRes.text();
    throw new Error(
      `Neon Auth account check failed (${signInRes.status}): ${errText}`
    );
  }

  const signInJson = (await signInRes.json()) as { user?: { id?: string } };
  if (!signInJson.user?.id) {
    throw new Error("Neon Auth did not return a user ID.");
  }

  return signInJson.user.id;
}

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";

  if (!connectionString) {
    throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL must be set.");
  }
  if (!authBaseUrl) {
    throw new Error("NEON_AUTH_BASE_URL must be set in .env.");
  }

  const raw = await promptForInputs();
  const parsed = parseInput(ownerBootstrapSchema, raw);
  if (!parsed.success) {
    throw new Error(parsed.error);
  }

  const authUserId = await ensureNeonAuthAccount({
    baseUrl: authBaseUrl,
    origin,
    ...parsed.data,
  });

function normalizeConnectionString(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const sslMode = url.searchParams.get("sslmode")?.toLowerCase();
    const useLibpqCompat = url.searchParams.get("uselibpqcompat") === "true";
    if (
      !useLibpqCompat &&
      (sslMode === "prefer" || sslMode === "require" || sslMode === "verify-ca")
    ) {
      url.searchParams.set("sslmode", "verify-full");
      return url.toString();
    }
  } catch {
    // Fall back to raw connection string if URL parsing fails.
  }
  return rawUrl;
}

  const pool = new Pool({ connectionString: normalizeConnectionString(connectionString) });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const ownerRole = await prisma.role.findUnique({
      where: { slug: "owner" },
      select: { id: true },
    });
    if (!ownerRole) {
      throw new Error(
        "Owner role not found. Run `npm.cmd run db:seed` first."
      );
    }

    const operationsDept = await prisma.department.findUnique({
      where: { slug: "operations" },
      select: { id: true },
    });

    const user = await prisma.$transaction(async (tx) => {
      const upsertedUser = await tx.user.upsert({
        where: { email: parsed.data.email },
        update: {
          name: parsed.data.name,
          authUserId,
          roleId: ownerRole.id,
          isActive: true,
          archivedAt: null,
        },
        create: {
          name: parsed.data.name,
          email: parsed.data.email,
          authUserId,
          roleId: ownerRole.id,
          isActive: true,
        },
      });

      if (operationsDept) {
        const existingEmployee = await tx.employee.findFirst({
          where: {
            OR: [{ userId: upsertedUser.id }, { email: parsed.data.email }],
          },
          select: { id: true },
        });

        if (!existingEmployee) {
          await tx.employee.create({
            data: {
              employeeCode: `YC-EMP-${randomBytes(3).toString("hex").toUpperCase()}`,
              userId: upsertedUser.id,
              departmentId: operationsDept.id,
              fullName: parsed.data.name,
              email: parsed.data.email,
              designation: "Founder & Owner",
              joiningDate: new Date(),
              employmentStatus: "ACTIVE",
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actorUserId: upsertedUser.id,
          action: "BOOTSTRAP_OWNER",
          entityType: "User",
          entityId: upsertedUser.id,
          summary: `Provisioned Owner account for ${parsed.data.email}`,
        },
      });

      return upsertedUser;
    });

    console.log(
      `Owner provisioned: ${user.email} (userId=${user.id}, authUserId=${authUserId})`
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to create Owner:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
