function walk(error: unknown): { name: string; message: string; code?: number }[] {
  const out: { name: string; message: string; code?: number }[] = []
  const seen = new Set<unknown>()
  let current: unknown = error
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current)
    const record = current as { name?: string; message?: string; code?: number; shortMessage?: string; cause?: unknown }
    out.push({
      name: record.name ?? '',
      message: record.shortMessage || record.message || '',
      code: typeof record.code === 'number' ? record.code : undefined,
    })
    current = record.cause
  }
  return out
}

export function isUserRejected(error: unknown): boolean {
  return walk(error).some((item) => item.code === 4001 || /user rejected|user denied|已拒绝/i.test(item.message))
}

export function isRevert(error: unknown): boolean {
  return walk(error).some((item) => /revert/i.test(item.name) || /execution reverted|reverted/i.test(item.message))
}

export function explainError(error: unknown): string {
  if (isUserRejected(error)) return '已取消签名'
  const chain = walk(error)
  const revert = chain.find((item) => /revert/i.test(item.message))
  if (revert?.message) return revert.message.replace(/^execution reverted:?\s*/i, '') || '合约回退'
  return chain.find((item) => item.message)?.message || '请求失败'
}
