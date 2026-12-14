# QKI 多签

手机优先的多签界面，用来操作本仓库的 `MultiSigWalletWithDailyLimit`。默认网络是 quarkblockchain（chain id `20181205`）。

钱包连接使用 EIP-1193、EIP-6963 和 WalletConnect。请在 TokenPocket、imToken、OKX 或 MetaMask 的内置浏览器里打开。系统浏览器需要 WalletConnect Project ID。

## 安装

需要 Node.js 22 或更新版本，以及 pnpm。

```sh
cd dapp
pnpm install
cp .env.example .env
```

`.env` 里的 `VITE_REOWN_PROJECT_ID` 从 [Reown Dashboard](https://dashboard.reown.com/) 获取。没有这项时，浏览器里已经注入的钱包仍然可以连接。

## 开发

```sh
pnpm dev
```

开发服务器监听局域网。手机和电脑在同一网络时，用钱包内置浏览器打开终端里显示的局域网地址。手机访问不了电脑上的 `localhost`。

```sh
pnpm test
pnpm build
```

静态文件在 `dist/`。这个目录没有 Service Worker，避免手机一直打开旧页面。

## 使用

- 钱包列表、导入和创建都按当前网络分开保存，数据在浏览器本地。
- 创建时优先使用工厂。还没有工厂时，可以先部署工厂，或直接部署钱包字节码。
- 存入 QKI 是普通转账。限额内、且没有 calldata 的转出，提交者一人即可执行。
- 代币转出、修改所有者和自定义调用都编码进 `submitTransaction`。
- 确认抽屉会显示完整地址、气价，以及签名账户至少要准备的 QKI。
- 设置页可以改 RPC、工厂地址、导入旧版 JSON，并在高级项里广播已签名交易。
