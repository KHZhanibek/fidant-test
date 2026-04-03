import { NextResponse } from "next/server";

import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { ApiError } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  try {
    const body: unknown = await req.json().catch(() => null);
    const email =
      body !== null &&
      typeof body === "object" &&
      "email" in body &&
      typeof (body as { email: unknown }).email === "string"
        ? (body as { email: string }).email.trim()
        : "";

    if (!email) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Укажите email" } },
        { status: 400 },
      );
    }

    const user = await prisma.users.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Неизвестный email — сначала выполните `npm run db:seed`",
          },
        },
        { status: 400 },
      );
    }

    const token = await createSessionToken(user.id);
    const res = NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        plan_tier: user.plan_tier,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json(e.toJSON(), { status: e.status });
    }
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
