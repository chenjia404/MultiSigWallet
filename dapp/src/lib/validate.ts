import { getAddress, isAddress, zeroAddress, type Address } from 'viem'

export function parseAddress(input: string): Address | null {
  const value = input.trim()
  if (!isAddress(value)) return null
  return getAddress(value)
}

export function validateOwners(rawOwners: string[], required: number): string | null {
  if (rawOwners.length < 1 || rawOwners.length > 50) return '所有者人数需要在 1 到 50 之间'
  const seen = new Set<string>()
  for (const raw of rawOwners) {
    const address = parseAddress(raw)
    if (!address) return '所有者里有无效地址'
    if (address === zeroAddress) return '所有者不能是零地址'
    if (seen.has(address)) return '所有者地址重复'
    seen.add(address)
  }
  if (!Number.isInteger(required) || required < 1 || required > rawOwners.length) {
    return '确认数需要在 1 和所有者人数之间'
  }
  return null
}

/** 移除最后一名所有者会触发 changeRequirement(0)，合约会回退。 */
export function canRemoveOwner(ownerCount: number): boolean {
  return ownerCount > 1
}

export function requiredAfterRemove(ownerCount: number, required: number): number {
  const next = ownerCount - 1
  if (next < 1) return required
  return required > next ? next : required
}

export function destinationError(raw: string): string | null {
  const address = parseAddress(raw)
  if (!address) return '目标地址无效'
  if (address === zeroAddress) return '不能转到零地址'
  return null
}
