import { createAppKit, type AppKit } from '@reown/appkit/react'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import type { AppKitNetwork } from '@reown/appkit/networks'
import type { Chain } from 'viem'
import type { Config } from 'wagmi'

let adapter: WagmiAdapter | undefined
let appKit: AppKit | undefined
let networkKey = ''

function asNetworks(chains: readonly Chain[]): [AppKitNetwork, ...AppKitNetwork[]] {
  return chains.map((chain) => ({
    ...chain,
    caipNetworkId: `eip155:${chain.id}`,
  })) as [AppKitNetwork, ...AppKitNetwork[]]
}

/** 只在用户选择 WalletConnect 时加载，避免首屏请求 Reown。 */
export async function prepareAppKit(chains: readonly [Chain, ...Chain[]]): Promise<Config> {
  const projectId = import.meta.env.VITE_REOWN_PROJECT_ID?.trim()
  if (!projectId) {
    throw new Error('未配置 VITE_REOWN_PROJECT_ID。请在钱包自带浏览器中打开，或在 .env 里填入 Project ID。')
  }
  const nextKey = chains.map((chain) => `${chain.id}:${chain.rpcUrls.default.http.join(',')}`).join('|')
  if (!adapter || !appKit || networkKey !== nextKey) {
    networkKey = nextKey
    const networks = asNetworks(chains)
    adapter = new WagmiAdapter({ networks, projectId, ssr: false })
    appKit = createAppKit({
      adapters: [adapter],
      networks,
      projectId,
      allowUnsupportedChain: true,
      metadata: {
        name: 'QKI 多签',
        description: 'QKI 多签钱包',
        url: window.location.origin,
        icons: [`${window.location.origin}/icon.svg`],
      },
      features: { analytics: false, email: false, socials: false },
    })
  }
  return adapter.wagmiConfig
}

export async function openAppKit() {
  await appKit?.open()
}
