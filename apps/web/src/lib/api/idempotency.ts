function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(',')}}`
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID()
}

// Retains one Idempotency-Key only while an uncertain timeout/network outcome for that exact payload is unresolved.
export class IdempotencyLedger {
  private readonly pending = new Map<string, { payload: string; key: string }>()

  acquire(slot: string, body: unknown): { key: string; reused: boolean } {
    const payload = canonicalize(body)
    const existing = this.pending.get(slot)
    if (existing && existing.payload === payload) {
      return { key: existing.key, reused: true }
    }
    const key = newIdempotencyKey()
    this.pending.set(slot, { payload, key })
    return { key, reused: false }
  }

  settle(slot: string): void {
    this.pending.delete(slot)
  }

  isPending(slot: string): boolean {
    return this.pending.has(slot)
  }

  clearAll(): void {
    this.pending.clear()
  }
}
