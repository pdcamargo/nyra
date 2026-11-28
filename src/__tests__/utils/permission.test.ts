import { describe, it, expect } from 'vitest'
import { extractPlan } from '../../renderer/src/utils/permission'

describe('extractPlan', () => {
  it('returns the plan string when input.plan is set', () => {
    expect(extractPlan({ plan: '## Step 1\n- Do the thing' })).toBe('## Step 1\n- Do the thing')
  })

  it('preserves multi-line markdown content', () => {
    const plan = '# Plan\n\n1. First\n2. Second\n\n```ts\nconst x = 1\n```'
    expect(extractPlan({ plan })).toBe(plan)
  })

  it('falls back to JSON when input.plan is missing', () => {
    const out = extractPlan({ other: 'value' })
    expect(out).toContain('```json')
    expect(out).toContain('"other": "value"')
  })

  it('falls back to JSON when input.plan is non-string', () => {
    const out = extractPlan({ plan: 42 })
    expect(out).toContain('```json')
    expect(out).toContain('"plan": 42')
  })

  it('falls back to JSON when input.plan is empty string', () => {
    const out = extractPlan({ plan: '   ' })
    expect(out).toContain('```json')
  })

  it('returns empty string for null/undefined input', () => {
    expect(extractPlan(null)).toBe('')
    expect(extractPlan(undefined)).toBe('')
  })
})
