export const PLAN_LIMITS: Record<string, number> = {
  starter: 30,
  pro: 100,
  executive: 500,
};

export function dailyLimitForTier(planTier: string): number {
  return PLAN_LIMITS[planTier] ?? PLAN_LIMITS.starter;
}
