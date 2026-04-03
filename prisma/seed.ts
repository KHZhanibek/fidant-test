import { PrismaClient } from "@prisma/client";

import { addDaysUTC, utcTodayKey } from "../src/lib/date-keys";

const prisma = new PrismaClient();

function rid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 12)}`;
}

async function main(): Promise<void> {
  const demo = await prisma.users.upsert({
    where: { email: "demo@fidant.local" },
    create: {
      email: "demo@fidant.local",
      name: "Demo User",
      plan_tier: "starter",
    },
    update: { name: "Demo User" },
  });

  const pro = await prisma.users.upsert({
    where: { email: "pro@fidant.local" },
    create: {
      email: "pro@fidant.local",
      name: "Pro User",
      plan_tier: "pro",
    },
    update: {},
  });

  await prisma.daily_usage_events.deleteMany({
    where: { user_id: { in: [demo.id, pro.id] } },
  });
  await prisma.daily_usage_cache.deleteMany({
    where: { user_id: { in: [demo.id, pro.id] } },
  });

  const today = utcTodayKey();
  const events: Array<{
    user_id: number;
    date_key: string;
    request_id: string;
    status: string;
    reserved_at: Date;
    committed_at: Date | null;
  }> = [];

  for (let i = 0; i < 7; i++) {
    const dk = addDaysUTC(today, -i);
    const committed = i === 0 ? 12 : i === 3 ? 28 : 5 + i;
    for (let c = 0; c < committed; c++) {
      const ts = new Date(`${dk}T12:00:00.000Z`);
      events.push({
        user_id: demo.id,
        date_key: dk,
        request_id: rid(`c-${dk}-${c}`),
        status: "committed",
        reserved_at: ts,
        committed_at: ts,
      });
    }
  }

  const t = `${today}T10:00:00.000Z`;
  events.push({
    user_id: demo.id,
    date_key: today,
    request_id: rid("active-r"),
    status: "reserved",
    reserved_at: new Date(),
    committed_at: null,
  });
  events.push({
    user_id: demo.id,
    date_key: today,
    request_id: rid("stale-r"),
    status: "reserved",
    reserved_at: new Date(Date.now() - 20 * 60 * 1000),
    committed_at: null,
  });
  events.push({
    user_id: demo.id,
    date_key: today,
    request_id: rid("committed-extra"),
    status: "committed",
    reserved_at: new Date(t),
    committed_at: new Date(t),
  });

  for (let i = 0; i < 3; i++) {
    const dk = addDaysUTC(today, -i);
    events.push({
      user_id: pro.id,
      date_key: dk,
      request_id: rid(`pro-${dk}`),
      status: "committed",
      reserved_at: new Date(`${dk}T15:00:00.000Z`),
      committed_at: new Date(`${dk}T15:00:00.000Z`),
    });
  }

  await prisma.daily_usage_events.createMany({ data: events });

  console.log("Seed OK — demo:", demo.email, "pro:", pro.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
