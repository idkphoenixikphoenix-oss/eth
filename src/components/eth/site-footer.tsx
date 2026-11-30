import { Link } from '@tanstack/react-router'
import { EthMark } from './logo'

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-content flex-col gap-3 px-4 py-6 text-xs text-text-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <EthMark className="size-3.5 text-text-2" />
          <span>© {new Date().getFullYear()} ETH. Invite only.</span>
        </div>
        <nav className="flex gap-4" aria-label="Footer">
          <Link to="/members" className="hover:text-text-2">Members</Link>
          <Link to="/discover" className="hover:text-text-2">Discover</Link>
          <a href="https://discord.gg/reimburse" target="_blank" rel="noreferrer" className="hover:text-text-2">Discord</a>
          <Link to="/terms" className="hover:text-text-2">Terms</Link>
          <Link to="/privacy" className="hover:text-text-2">Privacy</Link>
        </nav>
      </div>
    </footer>
  )
}
