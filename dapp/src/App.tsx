import { HashRouter, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { ActivityPage } from './pages/ActivityPage'
import { AddressBookPage } from './pages/AddressBookPage'
import { CreatePage } from './pages/CreatePage'
import { SettingsPage } from './pages/SettingsPage'
import { TxPage } from './pages/TxPage'
import { WalletPage } from './pages/WalletPage'
import { WalletsPage } from './pages/WalletsPage'
import { WalletProviders } from './wallet/provider'

export function App() {
  return (
    <WalletProviders>
      <HashRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<WalletsPage />} />
            <Route path="new" element={<CreatePage />} />
            <Route path="wallet/:address" element={<WalletPage />} />
            <Route path="wallet/:address/tx/:id" element={<TxPage />} />
            <Route path="activity" element={<ActivityPage />} />
            <Route path="book" element={<AddressBookPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </WalletProviders>
  )
}
