export function pilotLimits(env: NodeJS.ProcessEnv = process.env) {
  const bounded = (key: string, fallback: number, ceiling: number) => {
    const raw = env[key]
    if (raw === undefined || raw === '') return fallback
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value < 1 || value > ceiling) throw new Error(`invalid_pilot_limit:${key}`)
    return value
  }
  return {
    batchItems: bounded('EDITORIAL_PILOT_BATCH_ITEMS', 15, 100),
    newsOutputTokens: bounded('EDITORIAL_PILOT_NEWS_OUTPUT_TOKENS', 2048, 2048),
    reviewTargetMinutes: bounded('EDITORIAL_PILOT_REVIEW_TARGET_MINUTES', 30, 1440),
  }
}
