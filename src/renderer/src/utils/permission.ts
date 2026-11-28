/**
 * Extracts a renderable plan body from an ExitPlanMode tool input.
 *
 * Claude's ExitPlanMode tool sends `{ plan: string }` today. If the shape
 * ever changes, fall back to a JSON code block of the whole input so the
 * user still sees something useful instead of an empty dialog.
 */
export function extractPlan(input: Record<string, unknown> | null | undefined): string {
  if (!input) return ''
  const plan = (input as { plan?: unknown }).plan
  if (typeof plan === 'string' && plan.trim().length > 0) return plan
  return '```json\n' + JSON.stringify(input, null, 2) + '\n```'
}
