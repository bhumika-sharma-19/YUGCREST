import { Prisma } from "@/generated/prisma/client";

export function getPrismaErrorCode(error: unknown): string | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code;
  }
  return null;
}

export function isUniqueConstraintError(
  error: unknown,
  field?: string
): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }
  if (!field) return true;
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.includes(field);
  }
  return typeof target === "string" && target.includes(field);
}

export function isForeignKeyConstraintError(error: unknown): boolean {
  return getPrismaErrorCode(error) === "P2003";
}

export function isRecordNotFoundError(error: unknown): boolean {
  return getPrismaErrorCode(error) === "P2025";
}
