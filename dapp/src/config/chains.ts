import { defineChain, type Chain } from 'viem'
import { MULTICALL3 } from '../contracts/abi'

export const QKI_ID = 20181205
export const DEFAULT_QKI_RPCS = ['https://rpc1.qkirpc.org', 'https://rpc2.qkirpc.org']
export const QKI_EXPLORER = 'https://qkiscan.io'

export type ChainInput = {
  id: number
  name: string
  symbol: string
  decimals: number
  rpcUrls: string[]
  explorer?: string
}

export function makeChain(input: ChainInput): Chain {
  const urls = input.rpcUrls.map((url) => url.trim()).filter(Boolean)
  return defineChain({
    id: input.id,
    name: input.name,
    nativeCurrency: {
      name: input.symbol,
      symbol: input.symbol,
      decimals: input.decimals,
    },
    rpcUrls: { default: { http: urls } },
    blockExplorers: input.explorer
      ? { default: { name: '浏览器', url: input.explorer.replace(/\/$/, '') } }
      : undefined,
    contracts: {
      multicall3: { address: MULTICALL3 },
    },
  })
}

export function qkiChain(rpcUrls: string[] = DEFAULT_QKI_RPCS): Chain {
  return makeChain({
    id: QKI_ID,
    name: 'quarkblockchain',
    symbol: 'QKI',
    decimals: 18,
    rpcUrls,
    explorer: QKI_EXPLORER,
  })
}

export function insecureRpc(urls: string[]): boolean {
  return urls.some((url) => url.trim().toLowerCase().startsWith('http://'))
}
