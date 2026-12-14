import { formatUnits } from 'viem'

/** 列表上的缩短金额。完整数值用 formatUnits 原样展示。 */
export function formatAmount(value: bigint, decimals = 18, digits = 6): string {
  const text = formatUnits(value, decimals)
  const [whole, fraction = ''] = text.split('.')
  const cut = fraction.slice(0, digits).replace(/0+$/, '')
  return cut ? `${whole}.${cut}` : whole
}

export function formatGwei(gasPrice: bigint): string {
  return `${formatAmount(gasPrice, 9, 4)} gwei`
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function explorerTx(base: string | undefined, hash: string): string | null {
  if (!base) return null
  return `${base.replace(/\/$/, '')}/tx/${hash}`
}

export function explorerAddress(base: string | undefined, address: string): string | null {
  if (!base) return null
  return `${base.replace(/\/$/, '')}/address/${address}`
}
