import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { EthMark } from './logo'

export function SiteFooter() {
  const [siteName, setSiteName] = useState(() => typeof document === 'undefined' ? 'ETH' : document.documentElement.dataset.ethSiteName || 'ETH')
  const [supportContact, setSupportContact] = useState(() => typeof document === 'undefined' ? '' : document.documentElement.dataset.ethSupportContact || '')
  useEffect(() => {
    const update = () => {
      setSiteName(document.documentElement.dataset.ethSiteName || 'ETH')
      setSupportContact(document.documentElement.dataset.ethSupportContact || '')
    }
    window.addEventListener('eth:platform-settings', update)
    return () => window.removeEventListener('eth:platform-settings', update)
  }, [])
  const supportHref = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportContact) ? `mailto:${supportContact}` : supportContact
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-content flex-col gap-3 px-4 py-6 text-xs text-text-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <EthMark className="size-3.5 text-text-2" />
          <span>© {new Date().getFullYear()} {siteName}. Invite only.</span>
        </div>
        <nav className="flex gap-4" aria-label="Footer">
          <Link to="/members" className="hover:text-text-2">Members</Link>
          <Link to="/discover" className="hover:text-text-2">Discover</Link>
          <a href="https://discord.gg/Zgfnu3j4h" target="_blank" rel="noreferrer" className="hover:text-text-2">Discord</a>
          {supportContact && <a href={supportHref} target={supportContact.startsWith('https://') ? '_blank' : undefined} rel={supportContact.startsWith('https://') ? 'noreferrer' : undefined} className="hover:text-text-2">Support</a>}
          <Link to="/terms" className="hover:text-text-2">Terms</Link>
          <Link to="/privacy" className="hover:text-text-2">Privacy</Link>
        </nav>
      </div>
    </footer>
  )
}
