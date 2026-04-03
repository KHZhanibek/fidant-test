"use client";

import { useEffect, useState } from "react";

import { UsageStats } from "@/components/UsageStats";

export function HomeClient() {
  const [email, setEmail] = useState("demo@fidant.local");
  const [loggedIn, setLoggedIn] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/auth/session", { credentials: "include" });
        if (cancelled) return;
        if (res.ok) setLoggedIn(true);
      } finally {
        if (!cancelled) setSessionChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function login(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email }),
      });
      const json: unknown = await res.json();
      if (!res.ok && typeof json === "object" && json !== null && "error" in json) {
        const err = (json as { error?: { message?: string } }).error;
        setLoginError(err?.message ?? "Не удалось войти");
        setLoggedIn(false);
        return;
      }
      setLoggedIn(true);
    } catch {
      setLoginError("Ошибка сети");
      setLoggedIn(false);
    } finally {
      setBusy(false);
    }
  }

  if (!sessionChecked) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-12 text-sm text-zinc-600 dark:text-zinc-400">
        Проверка сессии…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-10 px-4 py-12 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Аналитика использования (демо)
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Войдите под тестовым пользователем, чтобы загрузить{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-xs dark:bg-zinc-900">
            GET /api/usage/stats
          </code>
          . Попробуйте <span className="font-mono">demo@fidant.local</span> после{" "}
          <span className="font-mono">npm run db:seed</span>.
        </p>
      </div>

      {!loggedIn ? (
        <form
          onSubmit={(ev) => void login(ev)}
          className="flex max-w-md flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
        >
          <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Эл. почта
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none ring-emerald-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
              type="email"
              autoComplete="username"
              required
            />
          </label>
          {loginError ? (
            <p className="text-sm text-red-600 dark:text-red-400">{loginError}</p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Вход…" : "Войти"}
          </button>
        </form>
      ) : (
        <UsageStats days={7} />
      )}
    </div>
  );
}
