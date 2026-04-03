import { prisma } from "@/lib/prisma";
import { dailyLimitForTier } from "@/lib/plans";
import { addDaysUTC, enumerateDateKeysInclusive, utcTodayKey } from "@/lib/date-keys";

const RESERVED_MAX_AGE_MS = 15 * 60 * 1000;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

function cacheTtlMs(): number {
  const raw = process.env.USAGE_CACHE_TTL_MS;
  const n = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_CACHE_TTL_MS;
}

export type UsageDayStat = {
  date: string;
  committed: number;
  reserved: number;
  limit: number;
  utilization: number;
};

export type UsageStatsPayload = {
  plan: string;
  daily_limit: number;
  period: { from: string; to: string };
  days: UsageDayStat[];
  summary: {
    total_committed: number;
    avg_daily: number;
    peak_day: { date: string; count: number };
    current_streak: number;
  };
};

async function computeMapsFromEvents(
  userId: number,
  from: string,
  to: string,
): Promise<{ committed: Map<string, number>; reserved: Map<string, number> }> {
  const cutoff = new Date(Date.now() - RESERVED_MAX_AGE_MS);

  const committedGroups = await prisma.daily_usage_events.groupBy({
    by: ["date_key"],
    where: {
      user_id: userId,
      status: "committed",
      date_key: { gte: from, lte: to },
    },
    _count: { _all: true },
  });

  const reservedGroups = await prisma.daily_usage_events.groupBy({
    by: ["date_key"],
    where: {
      user_id: userId,
      status: "reserved",
      reserved_at: { gte: cutoff },
      date_key: { gte: from, lte: to },
    },
    _count: { _all: true },
  });

  return {
    committed: new Map(committedGroups.map((g) => [g.date_key, g._count._all])),
    reserved: new Map(reservedGroups.map((g) => [g.date_key, g._count._all])),
  };
}

async function upsertCacheRange(
  userId: number,
  from: string,
  to: string,
): Promise<void> {
  const { committed, reserved } = await computeMapsFromEvents(userId, from, to);
  const keys = enumerateDateKeysInclusive(from, to);

  await prisma.$transaction(
    keys.map((date_key) =>
      prisma.daily_usage_cache.upsert({
        where: {
          user_id_date_key: { user_id: userId, date_key },
        },
        create: {
          user_id: userId,
          date_key,
          committed_count: committed.get(date_key) ?? 0,
          reserved_active_count: reserved.get(date_key) ?? 0,
        },
        update: {
          committed_count: committed.get(date_key) ?? 0,
          reserved_active_count: reserved.get(date_key) ?? 0,
        },
      }),
    ),
  );
}

async function loadOrRefreshCache(
  userId: number,
  from: string,
  to: string,
): Promise<Map<string, { committed: number; reserved: number }>> {
  const ttl = cacheTtlMs();
  const staleBefore = new Date(Date.now() - ttl);

  const existing = await prisma.daily_usage_cache.findMany({
    where: { user_id: userId, date_key: { gte: from, lte: to } },
  });

  const expected = enumerateDateKeysInclusive(from, to);
  const byDate = new Map(existing.map((r) => [r.date_key, r]));

  const needsRefresh = expected.some((d) => {
    const row = byDate.get(d);
    return !row || row.updated_at < staleBefore;
  });

  if (needsRefresh) {
    await upsertCacheRange(userId, from, to);
    const fresh = await prisma.daily_usage_cache.findMany({
      where: { user_id: userId, date_key: { gte: from, lte: to } },
    });
    return new Map(
      fresh.map((r) => [
        r.date_key,
        { committed: r.committed_count, reserved: r.reserved_active_count },
      ]),
    );
  }

  return new Map(
    existing.map((r) => [
      r.date_key,
      { committed: r.committed_count, reserved: r.reserved_active_count },
    ]),
  );
}

async function computeCurrentStreak(userId: number, endDateKey: string): Promise<number> {
  const start = addDaysUTC(endDateKey, -400);
  const rows = await prisma.daily_usage_events.groupBy({
    by: ["date_key"],
    where: {
      user_id: userId,
      status: "committed",
      date_key: { gte: start, lte: endDateKey },
    },
    _count: { _all: true },
  });

  const withCommits = new Set(
    rows.filter((r) => r._count._all > 0).map((r) => r.date_key),
  );

  let streak = 0;
  let d = endDateKey;
  for (let i = 0; i < 400; i++) {
    if (withCommits.has(d)) {
      streak++;
      d = addDaysUTC(d, -1);
    } else {
      break;
    }
  }
  return streak;
}

export async function getUsageStats(
  userId: number,
  planTier: string,
  daysParam: number,
): Promise<UsageStatsPayload> {
  const daily_limit = dailyLimitForTier(planTier);
  const to = utcTodayKey();
  const from = addDaysUTC(to, -(daysParam - 1));

  const data = await loadOrRefreshCache(userId, from, to);
  const dateKeys = enumerateDateKeysInclusive(from, to);

  const days: UsageDayStat[] = dateKeys.map((date) => {
    const row = data.get(date);
    const committed = row?.committed ?? 0;
    const reserved = row?.reserved ?? 0;
    const utilization =
      daily_limit > 0
        ? Math.round((committed / daily_limit) * 10_000) / 10_000
        : 0;
    return {
      date,
      committed,
      reserved,
      limit: daily_limit,
      utilization,
    };
  });

  const total_committed = days.reduce((s, d) => s + d.committed, 0);
  const n = days.length;
  const avg_daily = n > 0 ? Math.round((total_committed / n) * 10) / 10 : 0;

  let peak = { date: days[0]?.date ?? to, count: 0 };
  for (const d of days) {
    if (d.committed > peak.count) {
      peak = { date: d.date, count: d.committed };
    }
  }

  const current_streak = await computeCurrentStreak(userId, to);

  return {
    plan: planTier,
    daily_limit,
    period: { from, to },
    days,
    summary: {
      total_committed,
      avg_daily,
      peak_day: peak,
      current_streak,
    },
  };
}
