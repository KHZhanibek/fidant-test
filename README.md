# API аналитики использования (тестовое задание Fidant)

Next.js (App Router) + Prisma + PostgreSQL. Эндпоинт `GET /api/usage/stats` для авторизованных пользователей, React-панель `UsageStats`, таблица `daily_usage_cache` с инвалидацией по TTL и пересчётом из сырых `daily_usage_events`.

## Требования

- Node.js 20+
- Docker (для PostgreSQL) или любой экземпляр PostgreSQL 16

## Запуск

1. Скопируйте окружение и при необходимости поправьте:

   ```bash
   cp .env.example .env
   ```

2. Поднимите PostgreSQL (по умолчанию порт **5433**, чтобы не конфликтовать с локальным Postgres на 5432):

   ```bash
   docker compose up -d
   ```

3. Установите зависимости и примените миграции:

   ```bash
   npm install
   npx prisma migrate deploy
   ```

4. Заполните демо-пользователей и события:

   ```bash
   npm run db:seed
   ```

5. Запустите приложение:

   ```bash
   npm run dev
   ```

   Откройте [http://localhost:3000](http://localhost:3000), войдите как `demo@fidant.local` и проверьте график.

## API

### `POST /api/auth/login`

Тело: `{ "email": "<email из сида>" }`  
Выставляет HTTP-only cookie сессии (`usage_session`).

### `GET /api/auth/session`

Возвращает `{ user: { id, email, plan_tier } }`, если cookie валидна, иначе **401**. Нужен UI при загрузке, чтобы после обновления страницы сессия сохранялась.

### `GET /api/usage/stats?days=7`

- Нужен cookie сессии (тот же origin + `credentials: "include"` в браузере).
- `days`: целое **1–90**, по умолчанию **7**.
- Ошибки: `{ "error": { "code": "...", "message": "..." } }` с кодами **400** / **401** / **500**.

**Семантика**

- **committed** — только события `status = "committed"`.
- **reserved** — только `status = "reserved"` и `reserved_at` за последние **15 минут** (устаревшие резервы не считаются).
- Пропущенные календарные дни в окне возвращаются с нулями.
- **utilization** = `committed / daily_limit` по тарифу (`starter` 30, `pro` 100, `executive` 500).
- **current_streak** — подряд идущие дни, заканчиваясь **сегодня (UTC)**, с хотя бы одним committed, назад до разрыва (не ограничено параметром `days`).

### Кэш

`daily_usage_cache` хранит по пользователю и дню `committed_count` и `reserved_active_count`. Строки старше `USAGE_CACHE_TTL_MS` (по умолчанию 5 минут) пересчитываются из сырых событий и upsert. Если кэш свежий на всём диапазоне, читается только эта таблица.

## Скрипты

| Скрипт            | Назначение              |
| ----------------- | ----------------------- |
| `npm run dev`     | Режим разработки        |
| `npm run build`   | Сборка production       |
| `npm run start`   | Запуск production       |
| `npm run lint`    | ESLint                  |
| `npm run db:seed` | Запуск `prisma/seed.ts` |

## Допущения

- **UTC для дат**: `date_key` и скользящее окно — календарные даты **UTC** (`YYYY-MM-DD`), как у `toISOString().slice(0, 10)`.
- **Авторизация** упрощена (JWT в HTTP-only cookie после поиска по email) — в проде нужны пароли/OAuth и защита от CSRF.
- **Серия (streak)** считается за пределами окна `days`, чтобы отражать реальную текущую серию до сегодня.

## Что бы доработал при большем времени

- Интеграционные тесты (API + Prisma) и контрактные тесты JSON.
- Фоновое обновление кэша по событиям commit/reserve, а не только по TTL.
- Отдельные read-модели или materialized views при большом объёме событий.
- Rate limiting и аудит для `/api/auth/login`.

## Лицензия

Приватная сдача тестового задания — не для распространения.
