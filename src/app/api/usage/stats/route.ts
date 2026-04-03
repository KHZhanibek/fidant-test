import { NextResponse } from "next/server";

import { readSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUsageStats } from "@/lib/usage-stats";

export const dynamic = "force-dynamic";

function parseDaysParam(raw: string | null): number {
  if (raw === null || raw === "") return 7;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1 || n > 90) {
    throw new Error("INVALID_DAYS");
  }
  return n;
}

export async function GET(req: Request): Promise<Response> {
  try {
    const userId = await readSessionUserId();
    if (userId === null) {
      return NextResponse.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Требуется авторизация",
          },
        },
        { status: 401 },
      );
    }

    const url = new URL(req.url);
    let days: number;
    try {
      days = parseDaysParam(url.searchParams.get("days"));
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Параметр days: от 1 до 90 (по умолчанию 7)",
          },
        },
        { status: 400 },
      );
    }

    const user = await prisma.users.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json(
        {
          error: { code: "UNAUTHORIZED", message: "Пользователь не найден" },
        },
        { status: 401 },
      );
    }

    const stats = await getUsageStats(userId, user.plan_tier, days);
    return NextResponse.json(stats);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Внутренняя ошибка",
        },
      },
      { status: 500 },
    );
  }
}
