import { useEffect, useRef, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { bookName } from '../storage/db'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function FullAddress({ chainId, address }: { chainId: number; address: string }) {
  const name = bookName(chainId, address as `0x${string}`)
  const edge = address.length > 10
  return (
    <div className="full-address">
      {name ? <strong>{name}</strong> : null}
      <code>
        {edge ? <span className="edge">{address.slice(0, 6)}</span> : address}
        {edge ? address.slice(6, -4) : null}
        {edge ? <span className="edge">{address.slice(-4)}</span> : null}
      </code>
    </div>
  )
}

export function Qr({ text }: { text: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) void QRCode.toCanvas(ref.current, text, { width: 180, margin: 1 })
  }, [text])
  return <canvas ref={ref} className="qr" aria-label="收款二维码" />
}

export async function shareText(text: string) {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return
    } catch {
      return
    }
  }
  await navigator.clipboard.writeText(text)
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="drawer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="drawer-bar">
        <strong>{title}</strong>
        <button type="button" onClick={onClose}>关闭</button>
      </div>
      <div className="drawer-body">{children}</div>
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>
}
