import { useState, useEffect } from 'react'
import { fetchProjectStats, fetchContractStats, type ProjectStats } from '../../lib/api'

export default function Header() {
  const [ticker, setTicker] = useState({ projects: 0, contracts: 0, updated: '' })
  const [loading, setLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    Promise.all([
      fetchProjectStats().catch(() => ({ total_projects: 0 }) as ProjectStats),
      fetchContractStats().catch(() => ({ total_contracts: 0 })),
    ]).then(([pStats, cStats]) => {
      setTicker({
        projects: pStats.total_projects,
        contracts: cStats.total_contracts || 0,
        updated: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
      })
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const navItems = [
    { href: '/', label: 'Home' },
    { href: '/ledger', label: 'Ledger' },
    { href: '/projects', label: 'Projects' },
    { href: '/contracts', label: 'Contracts' },
    { href: '/analytics', label: 'Analysis' },
  ]

  return (
    <header className="sticky top-0 z-50 bg-ivory-surface border-b border-edge">
      <div className="max-w-[1200px] mx-auto px-4 h-14 flex items-center justify-between">
        {/* Brand */}
        <a href="/" className="font-masthead text-xl text-ink-deep">
          OpenSpends<span className="text-forest">NG</span>
        </a>

        {/* Desktop navigation */}
        <nav className="hidden md:flex gap-1">
          {navItems.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="px-3 py-1.5 text-nav-label text-ink-mid hover:bg-parchment hover:text-ink-deep transition-colors"
            >
              {label}
            </a>
          ))}
        </nav>

        {/* Menu button (mobile) */}
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="md:hidden w-10 h-10 flex flex-col items-center justify-center gap-1.5 hover:bg-parchment transition-colors"
          aria-label="Toggle menu"
        >
          <span className={`block w-5 h-[2px] bg-ink-deep transition-transform ${menuOpen ? 'rotate-45 translate-y-[3.5px]' : ''}`} />
          <span className={`block w-5 h-[2px] bg-ink-deep transition-opacity ${menuOpen ? 'opacity-0' : ''}`} />
          <span className={`block w-5 h-[2px] bg-ink-deep transition-transform ${menuOpen ? '-rotate-45 -translate-y-[3.5px]' : ''}`} />
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-t border-edge bg-ivory-surface">
          <nav className="flex flex-col px-4 py-2 divide-y divide-edge">
            {navItems.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="py-3 text-nav-label text-ink-deep"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      )}

      {/* Live data strip */}
      <div className="bg-ink-deep text-ivory-surface py-2">
        <div className="max-w-[1200px] mx-auto px-4">
          <div className="flex gap-6 text-data-sm items-center">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-forest" aria-hidden />
              <span className="text-ink-faint">Live</span>
            </span>
            <a href="/ledger?type=project" className="whitespace-nowrap hover:underline underline-offset-2">
              <span className="text-ink-faint">Projects</span>
              <span className="ml-2 text-ivory-surface">
                {loading ? '...' : ticker.projects.toLocaleString()}
              </span>
            </a>
            <a href="/contracts" className="whitespace-nowrap hover:underline underline-offset-2">
              <span className="text-ink-faint">Contracts</span>
              <span className="ml-2 text-ivory-surface">
                {loading ? '...' : ticker.contracts.toLocaleString()}
              </span>
            </a>
            <span className="whitespace-nowrap hidden lg:inline">
              <span className="text-ink-faint">Updated</span>
              <span className="ml-2 text-ivory-surface">
                {loading ? '...' : ticker.updated}
              </span>
            </span>
          </div>
        </div>
      </div>
    </header>
  )
}
