export type PendingHead = { executed: boolean }

/**
 * newestFirst 从最新编号往旧编号排列。
 * 跳过已执行记录，凑满 pageSize 或看过 maxScan 笔就停。
 */
export function collectPending<T extends PendingHead>(
  newestFirst: readonly T[],
  pageSize = 10,
  maxScan = 100,
): T[] {
  const pending: T[] = []
  const scanned = Math.min(newestFirst.length, maxScan)
  for (let index = 0; index < scanned && pending.length < pageSize; index += 1) {
    if (!newestFirst[index].executed) pending.push(newestFirst[index])
  }
  return pending
}
