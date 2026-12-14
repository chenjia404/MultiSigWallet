const PREFIX = 'qki-multisig:inflight:'

export function inflightKey(chainId: number, account: string, label: string) {
  return `${PREFIX}${chainId}:${account.toLowerCase()}:${label}`
}

export function readInflight(key: string): `0x${string}` | null {
  const value = sessionStorage.getItem(key)
  return value?.startsWith('0x') ? value as `0x${string}` : null
}

export function writeInflight(key: string, hash: `0x${string}`) {
  sessionStorage.setItem(key, hash)
}

export function clearInflight(key: string) {
  sessionStorage.removeItem(key)
}
