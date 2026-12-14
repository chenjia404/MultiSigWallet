export type GasKind = 'native' | 'token' | 'custom' | 'admin'

/** 多签记账（写入确认、交易结构）的固定开销。 */
export const BOOKKEEPING_GAS = 150_000n

const FLOOR: Record<GasKind, bigint> = {
  native: 100_000n,
  token: 200_000n,
  custom: 300_000n,
  admin: 180_000n,
}

function ceilDiv(value: bigint, divisor: bigint): bigint {
  return (value + divisor - 1n) / divisor
}

/**
 * 会立刻执行时，按内部调用燃料的 64/63 再加记账开销。
 * external_call 使用 call(gas())，EVM 最多转发剩余燃料的 63/64。
 * 只记一票时外层估算不会跑到内部调用，不能拿那个数去执行。
 */
export function gasLimitFor(input: {
  willExecute: boolean
  kind: GasKind
  innerGas: bigint | null
  outerEstimate: bigint | null
}): bigint {
  if (input.willExecute) {
    const inner = input.kind === 'native' ? 21_000n : (input.innerGas ?? FLOOR[input.kind])
    return ceilDiv(inner * 64n, 63n) + BOOKKEEPING_GAS
  }
  if (input.outerEstimate && input.outerEstimate > 0n) return (input.outerEstimate * 120n) / 100n
  return FLOOR[input.kind]
}

/** 部署合约必须有成功的估算，避免用一个过大的上限把余额冻住。 */
export function deployGasLimit(estimate: bigint): bigint {
  return (estimate * 120n) / 100n
}
