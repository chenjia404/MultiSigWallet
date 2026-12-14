import { describe, expect, it } from 'vitest'
import { collectPending } from './pending'

describe('待确认往回查找', () => {
  it('跳过最新的已执行交易，找到更早的待确认', () => {
    const newestFirst = [
      ...Array.from({ length: 12 }, () => ({ executed: true, id: 'done' })),
      { executed: false, id: 'pending' },
    ]
    expect(collectPending(newestFirst).map((item) => item.id)).toEqual(['pending'])
  })

  it('看过 100 笔就停止', () => {
    const newestFirst = [
      ...Array.from({ length: 100 }, () => ({ executed: true })),
      { executed: false, id: 'too-old' },
    ]
    expect(collectPending(newestFirst)).toEqual([])
  })

  it('最多返回 10 笔待确认', () => {
    const newestFirst = Array.from({ length: 30 }, (_, index) => ({ executed: false, id: index }))
    expect(collectPending(newestFirst)).toHaveLength(10)
  })
})
