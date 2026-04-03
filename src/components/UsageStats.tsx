"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type UsageStatsData = {
  plan: string;
  daily_limit: number;
  period: { from: string; to: string };
  days: Array<{
    date: string;
    committed: number;
    reserved: number;
    limit: number;
    utilization: number;
  }>;
  summary: {
    total_committed: number;
    avg_daily: number;
    peak_day: { date: string; count: number };
    current_streak: number;
  };
};

type ApiErr = { error: { code: string; message: string } };

function isApiErr(x: unknown): x is ApiErr {
  return (
    typeof x === "object" &&
    x !== null &&
    "error" in x &&
    typeof (x as ApiErr).error === "object" &&
    (x as ApiErr).error !== null &&
    "message" in (x as ApiErr).error
  );
}

export function UsageStats(props: { days?: number }) {
  const days = props.days ?? 7;
  const [data, setData] = useState<UsageStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/usage/stats?days=${days}`, {
        credentials: "include",
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const msg = isApiErr(json)
          ? json.error.message
          : `Ошибка запроса (${res.status})`;
        setError(msg);
        setData(null);
        return;
      }
      setData(json as UsageStatsData);
    } catch {
      setError("Ошибка сети");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-zinc-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
        Загрузка статистики…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
        <p className="font-medium">Не удалось загрузить статистику</p>
        <p className="mt-1 text-sm">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-4 rounded-lg bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700"
        >
          Повторить
        </button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const chartRows = data.days.map((d) => ({
    date: d.date.slice(5),
    committed: d.committed,
    reserved: d.reserved,
  }));

  const today = data.period.to;
  const todayRow = data.days.find((d) => d.date === today);
  const todayCommitted = todayRow?.committed ?? 0;
  const pct =
    data.daily_limit > 0
      ? Math.min(100, Math.round((todayCommitted / data.daily_limit) * 100))
      : 0;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Аналитика использования
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Тариф <span className="font-medium">{data.plan}</span> · Дневной лимит{" "}
          <span className="font-medium">{data.daily_limit}</span> ходов · Период{" "}
          <span className="font-mono text-xs">
            {data.period.from} → {data.period.to}
          </span>
        </p>
      </header>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h3 className="mb-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Сегодня и лимит
        </h3>
        <div className="mb-2 flex justify-between text-sm text-zinc-600 dark:text-zinc-400">
          <span>
            {todayCommitted} / {data.daily_limit} подтверждено
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h3 className="mb-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Использование по дням
        </h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-zinc-200 dark:stroke-zinc-800" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} className="text-zinc-500" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} className="text-zinc-500" />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: "1px solid #e4e4e7",
                  fontSize: 12,
                }}
              />
              <Bar dataKey="committed" name="Подтверждено" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="reserved" name="Резерв (активный)" fill="#a78bfa" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          В резерве учитываются только бронирования моложе 15 минут.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Всего подтверждено" value={String(data.summary.total_committed)} />
        <StatCard
          label="Среднее в день"
          value={String(data.summary.avg_daily)}
        />
        <StatCard
          label="Пиковый день"
          value={`${data.summary.peak_day.count} (${data.summary.peak_day.date})`}
        />
        <StatCard
          label="Текущая серия"
          value={`${data.summary.current_streak} дн.`}
        />
      </section>
    </div>
  );
}

function StatCard(props: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{props.label}</p>
      <p className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        {props.value}
      </p>
    </div>
  );
}
