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
    { href: '/map', label: 'Map' },
  ]

  return (
    <header className="border-b-[3px] border-ink-deep bg-cream-page sticky top-0 z-50">
      <div className="max-w-[1200px] mx-auto px-4 h-14 flex items-center justify-between">
        {/* Logo / Masthead */}
        <a href="/" className="font-masthead text-2xl text-ink-deep tracking-tight">
          OpenSpends<span className="text-oxblood">NG</span>
        </a>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex gap-0 divide-x divide-ink-deep">
          {navItems.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="px-4 py-2 text-nav-label text-ink-deep hover:bg-selection transition-colors"
            >
              {label}
            </a>
          ))}
        </nav>

        {/* Burger button (mobile) */}
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="md:hidden w-10 h-10 flex flex-col items-center justify-center gap-1.5 hover:bg-selection transition-colors"
          aria-label="Toggle menu"
        >
          <span className={`block w-5 h-[2px] bg-ink-deep transition-transform ${menuOpen ? 'rotate-45 translate-y-[3.5px]' : ''}`} />
          <span className={`block w-5 h-[2px] bg-ink-deep transition-opacity ${menuOpen ? 'opacity-0' : ''}`} />
          <span className={`block w-5 h-[2px] bg-ink-deep transition-transform ${menuOpen ? '-rotate-45 -translate-y-[3.5px]' : ''}`} />
        </button>
      </div>

      {/* Mobile dropdown menu */}
      {menuOpen && (
        <div className="md:hidden border-t-[1px] border-ink-deep bg-ivory-surface">
          <nav className="flex flex-col divide-y divide-ink-deep/20">
            {navItems.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="px-6 py-3 text-nav-label text-ink-deep hover:bg-selection transition-colors"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      )}

      {/* Ticker Strip */}
      <div className="border-t-[1px] border-b-[1px] border-ink-deep bg-ink-deep text-cream-page py-2 overflow-hidden">
        <div className="max-w-[1200px] mx-auto px-4">
          <div className="flex gap-8 text-data-sm items-center">
            <a href="/ledger?type=project" className="whitespace-nowrap hover:underline underline-offset-2">
              <span className="text-ink-faint">PROJECTS:</span>
              <span className="ml-2 text-ivory-surface">
                {loading ? '...' : ticker.projects.toLocaleString()}
              </span>
            </a>
            <a href="/contracts" className="whitespace-nowrap hover:underline underline-offset-2">
              <span className="text-ink-faint">CONTRACTS:</span>
              <span className="ml-2 text-ivory-surface">
                {loading ? '...' : ticker.contracts.toLocaleString()}
              </span>
            </a>
            <span className="whitespace-nowrap hidden lg:inline">
              <span className="text-ink-faint">UPDATED:</span>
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
