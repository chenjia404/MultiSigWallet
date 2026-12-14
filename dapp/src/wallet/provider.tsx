import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPublicClient, fallback, http, type Chain, type PublicClient } from 'viem'
import { useAccount, WagmiProvider, type Config } from 'wagmi'
import { QKI_ID, makeChain, qkiChain } from '../config/chains'
import { setActiveChain, useDb } from '../storage/db'
import { createInjectedConfig } from './config'

const queryClient = new QueryClient()

type AppContextValue = {
  chain: Chain
  chains: readonly [Chain, ...Chain[]]
  client: PublicClient
  connectWalletConnect: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function useAppContext() {
  const value = useContext(AppContext)
  if (!value) throw new Error('应用上下文尚未就绪')
  return value
}

export function WalletProviders({ children }: { children: ReactNode }) {
  const db = useDb()
  const [wcConfig, setWcConfig] = useState<Config | null>(null)
  const [wcEpoch, setWcEpoch] = useState(0)
  const pendingOpen = useRef(false)

  const chains = useMemo(() => {
    const override = db.rpcOverrides.find((item) => item.chainId === QKI_ID)?.urls
    const qki = qkiChain(override?.length ? override : undefined)
    const custom = db.customChains
      .filter((item) => item.id !== QKI_ID && item.rpcUrls.length > 0)
      .map((item) => makeChain({
        id: item.id,
        name: item.name,
        symbol: item.symbol,
        decimals: item.decimals,
        rpcUrls: db.rpcOverrides.find((rpc) => rpc.chainId === item.id)?.urls ?? item.rpcUrls,
        explorer: item.explorer || undefined,
      }))
    return [qki, ...custom] as [Chain, ...Chain[]]
  }, [db])

  const injected = useMemo(() => createInjectedConfig(chains), [chains])
  const chain = chains.find((item) => item.id === db.activeChainId) ?? chains[0]
  const client = useMemo(() => createPublicClient({
    chain,
    transport: fallback(chain.rpcUrls.default.http.map((url) => http(url, { timeout: 12_000 }))),
  }), [chain])

  useEffect(() => {
    if (chain.id !== db.activeChainId) setActiveChain(chain.id)
  }, [chain.id, db.activeChainId])

  useEffect(() => {
    if (!pendingOpen.current || !wcConfig) return
    pendingOpen.current = false
    void import('./appkit').then((mod) => mod.openAppKit())
  }, [wcConfig, wcEpoch])

  async function connectWalletConnect() {
    const { prepareAppKit } = await import('./appkit')
    const next = await prepareAppKit(chains)
    pendingOpen.current = true
    setWcConfig(next)
    setWcEpoch((value) => value + 1)
  }

  const config = wcConfig ?? injected
  return (
    <AppContext.Provider value={{ chain, chains, client, connectWalletConnect }}>
      <WagmiProvider config={config} reconnectOnMount>
        <QueryClientProvider client={queryClient}>
          <FollowWallet chains={chains} />
          {children}
        </QueryClientProvider>
      </WagmiProvider>
    </AppContext.Provider>
  )
}

/** 钱包已连接时，页面改用钱包当前网络（仅限已配置 RPC 的链）。 */
function FollowWallet({ chains }: { chains: readonly Chain[] }) {
  const db = useDb()
  const { chainId, isConnected } = useAccount()
  useEffect(() => {
    if (!isConnected || chainId == null) return
    if (chainId === db.activeChainId) return
    if (!chains.some((item) => item.id === chainId)) return
    setActiveChain(chainId)
  }, [chainId, chains, db.activeChainId, isConnected])
  return null
}
