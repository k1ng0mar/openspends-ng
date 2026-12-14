import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const location = useLocation()

  const navItems = [
    { href: '/ledger', label: 'Ledger' },
    { href: '/projects', label: 'Projects' },
    { href: '/contracts', label: 'Contracts' },
    { href: '/analytics', label: 'Analysis' },
  ]

  function submit(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `/ledger?q=${encodeURIComponent(q)}` : '/ledger')
    setMenuOpen(false)
  }

  const isActive = (href: string) =>
    location.pathname === href || location.pathname.startsWith(`${href}/`)

  return (
    <header className="sticky top-0 z-50 bg-ivory-surface border-b border-edge">
      <div className="max-w-[1200px] mx-auto px-4 h-16 flex items-center gap-6">
        <Link
          to="/"
          className="font-masthead text-[19px] tracking-tight text-ink-deep whitespace-nowrap"
        >
          OpenSpends<span className="text-forest">NG</span>
        </Link>

        <nav className="hidden md:flex items-center gap-5">
          {navItems.map(({ href, label }) => (
            <Link
              key={href}
              to={href}
              className={`text-[14.5px] py-1 border-b-2 transition-colors ${
                isActive(href)
                  ? 'text-ink-deep font-semibold border-forest'
                  : 'text-ink-muted border-transparent hover:text-ink-deep'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <form onSubmit={submit} role="search" className="ml-auto hidden md:block">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a project, ministry, state or contract"
            aria-label="Search records"
            className="w-[300px] h-9 px-3 text-sm bg-cream-page border border-edge rounded-md text-ink-deep placeholder:text-ink-faint focus:outline-none focus:border-forest focus:bg-ivory-surface focus:ring-1 focus:ring-forest/30"
          />
        </form>

        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="md:hidden ml-auto w-10 h-10 flex flex-col items-center justify-center gap-1.5 hover:bg-parchment rounded-md"
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span className={`block w-5 h-[2px] bg-ink-deep transition-transform ${menuOpen ? 'rotate-45 translate-y-[3.5px]' : ''}`} />
          <span className={`block w-5 h-[2px] bg-ink-deep transition-opacity ${menuOpen ? 'opacity-0' : ''}`} />
          <span className={`block w-5 h-[2px] bg-ink-deep transition-transform ${menuOpen ? '-rotate-45 -translate-y-[3.5px]' : ''}`} />
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-edge bg-ivory-surface px-4 py-3 space-y-3">
          <form onSubmit={submit} role="search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a project, ministry, state or contract"
              aria-label="Search records"
              className="w-full h-10 px-3 text-sm bg-cream-page border border-edge rounded-md text-ink-deep placeholder:text-ink-faint focus:outline-none focus:border-forest"
            />
          </form>
          <nav className="flex flex-col divide-y divide-edge">
            {navItems.map(({ href, label }) => (
              <Link
                key={href}
                to={href}
                onClick={() => setMenuOpen(false)}
                className="py-3 text-[15px] text-ink-deep"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  )
}
