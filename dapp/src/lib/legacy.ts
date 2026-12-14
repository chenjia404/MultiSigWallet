import { getAddress, isAddress, type Abi, type Address } from 'viem'

export type LegacyImport = {
  wallets: { address: Address; name: string }[]
  owners: { address: Address; name: string }[]
  tokens: { wallet: Address; address: Address; name: string; symbol: string; decimals: number }[]
  abis: { address: Address; name: string; abi: Abi }[]
  book: { address: Address; name: string }[]
}

function checksum(value: unknown): Address | null {
  if (typeof value !== 'string' || !isAddress(value)) return null
  return getAddress(value)
}

function nameOf(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (value && typeof value === 'object' && 'name' in value && typeof value.name === 'string' && value.name.trim()) {
    return value.name.trim()
  }
  return fallback
}

/** 接受旧版导出的 JSON：wallets、owners、tokens、abis、addressBook。 */
export function parseLegacyConfig(raw: string): LegacyImport {
  const data = JSON.parse(raw) as Record<string, unknown>
  const result: LegacyImport = { wallets: [], owners: [], tokens: [], abis: [], book: [] }
  const wallets = data.wallets
  if (wallets && typeof wallets === 'object') {
    for (const [key, value] of Object.entries(wallets as Record<string, unknown>)) {
      const address = checksum(key) ?? checksum((value as { address?: string })?.address)
      if (!address || !value || typeof value !== 'object') continue
      const record = value as { name?: unknown; owners?: unknown; tokens?: unknown }
      result.wallets.push({ address, name: nameOf(record.name, '导入的多签') })
      if (record.owners && typeof record.owners === 'object') {
        for (const [ownerKey, ownerValue] of Object.entries(record.owners as Record<string, unknown>)) {
          const owner = checksum(ownerKey) ?? checksum((ownerValue as { address?: string })?.address)
          if (owner) result.owners.push({ address: owner, name: nameOf(ownerValue, '所有者') })
        }
      }
      if (record.tokens && typeof record.tokens === 'object') {
        for (const [tokenKey, tokenValue] of Object.entries(record.tokens as Record<string, unknown>)) {
          const token = checksum(tokenKey) ?? checksum((tokenValue as { address?: string })?.address)
          if (!token || !tokenValue || typeof tokenValue !== 'object') continue
          const tokenRecord = tokenValue as { name?: unknown; symbol?: unknown; decimals?: unknown }
          const decimals = Number(tokenRecord.decimals)
          result.tokens.push({
            wallet: address,
            address: token,
            name: nameOf(tokenRecord.name, '代币'),
            symbol: typeof tokenRecord.symbol === 'string' ? tokenRecord.symbol : 'TOKEN',
            decimals: Number.isInteger(decimals) ? decimals : 18,
          })
        }
      }
    }
  }
  const book = data.addressBook
  if (book && typeof book === 'object') {
    for (const [key, value] of Object.entries(book as Record<string, unknown>)) {
      const address = checksum(key) ?? checksum((value as { address?: string })?.address)
      if (address) result.book.push({ address, name: nameOf(value, '地址') })
    }
  }
  const abis = data.abis
  if (abis && typeof abis === 'object') {
    for (const [key, value] of Object.entries(abis as Record<string, unknown>)) {
      const address = checksum(key)
      if (!address) continue
      if (Array.isArray(value)) result.abis.push({ address, name: '合约', abi: value as Abi })
      else if (value && typeof value === 'object' && Array.isArray((value as { abi?: unknown }).abi)) {
        const record = value as { abi: Abi; name?: string }
        result.abis.push({ address, name: record.name || '合约', abi: record.abi })
      }
    }
  }
  return result
}
