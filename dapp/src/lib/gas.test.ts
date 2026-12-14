import { describe, expect, it } from 'vitest'
import { gasLimitFor } from './gas'

describe('燃料上限', () => {
  it('立刻执行的纯 QKI 转账按 21000 乘 64/63 再加记账开销', () => {
    expect(gasLimitFor({
      willExecute: true,
      kind: 'native',
      innerGas: null,
      outerEstimate: 80_000n,
    })).toBe((21_000n * 64n + 62n) / 63n + 150_000n)
  })

  it('代币转账在内部估算失败时使用 20 万的保底', () => {
    const inner = 200_000n
    expect(gasLimitFor({
      willExecute: true,
      kind: 'token',
      innerGas: null,
      outerEstimate: null,
    })).toBe((inner * 64n + 62n) / 63n + 150_000n)
  })

  it('只记一票时用外层估算上浮 20%', () => {
    expect(gasLimitFor({
      willExecute: false,
      kind: 'token',
      innerGas: 80_000n,
      outerEstimate: 100_000n,
    })).toBe(120_000n)
  })

  it('不会退回旧界面的 3141592 上限', () => {
    const limit = gasLimitFor({
      willExecute: true,
      kind: 'custom',
      innerGas: null,
      outerEstimate: null,
    })
    expect(limit).toBeLessThan(3_141_592n)
  })
})
