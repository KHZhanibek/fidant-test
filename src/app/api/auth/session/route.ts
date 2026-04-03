import { NextResponse } from "next/server";

import { readSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const userId = await readSessionUserId();
  if (userId === null) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Требуется авторизация" } },
      { status: 401 },
    );
  }

  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { id: true, email: true, plan_tier: true },
  });

  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Пользователь не найден" } },
      { status: 401 },
    );
  }

  return NextResponse.json({ user });
}
