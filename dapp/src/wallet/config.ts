import { fallback, http, type Chain } from 'viem'
import { createConfig, injected, type Config } from 'wagmi'

export function createInjectedConfig(chains: readonly [Chain, ...Chain[]]): Config {
  return createConfig({
    chains,
    connectors: [injected({ shimDisconnect: true })],
    multiInjectedProviderDiscovery: true,
    ssr: false,
    transports: Object.fromEntries(chains.map((chain) => [
      chain.id,
      fallback(chain.rpcUrls.default.http.map((url) => http(url, { timeout: 12_000 }))),
    ])),
  })
}
