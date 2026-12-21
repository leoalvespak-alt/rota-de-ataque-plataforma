import { describe, expect, it } from 'vitest'
import { pilotLimits } from './pilot-limits.js'

describe('limites do piloto', () => {
  it('mantém limites padrão e rejeita valores fora da faixa', () => {
    expect(pilotLimits({})).toEqual({ batchItems: 15, newsOutputTokens: 2048, reviewTargetMinutes: 30 })
    expect(pilotLimits({ EDITORIAL_PILOT_BATCH_ITEMS: '5' }).batchItems).toBe(5)
    expect(() => pilotLimits({ EDITORIAL_PILOT_NEWS_OUTPUT_TOKENS: '2049' })).toThrow('invalid_pilot_limit')
    expect(() => pilotLimits({ EDITORIAL_PILOT_BATCH_ITEMS: '0' })).toThrow('invalid_pilot_limit')
  })
})
