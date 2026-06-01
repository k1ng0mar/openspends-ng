export default function Footer() {
  const pages = [
    { href: '/', label: 'Home' },
    { href: '/ledger', label: 'Ledger' },
    { href: '/projects', label: 'Projects' },
    { href: '/contracts', label: 'Contracts' },
    { href: '/analytics', label: 'Analysis' },
    { href: '/map', label: 'Map' },
  ]

  return (
    <footer className="border-t-[3px] border-ink-deep bg-cream-page mt-auto">
      <div className="max-w-[1200px] mx-auto px-4 py-8">
        {/* Top row: logo + page links */}
        <div className="flex flex-col md:flex-row justify-between gap-6 mb-6">
          {/* Brand */}
          <div className="space-y-1">
            <p className="font-masthead text-lg text-ink-deep">
              OpenSpends<span className="text-oxblood">NG</span>
            </p>
            <p className="text-data-sm text-ink-muted max-w-xs">
              Public budget transparency for Nigerian citizens.
              Federal, state, and local government spending tracked by ministry,
              project, and geolocation.
            </p>
          </div>

          {/* Page links */}
          <div className="flex flex-wrap gap-0 divide-x divide-ink-deep h-fit">
            {pages.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="px-3 py-1 text-nav-label text-ink-deep hover:bg-selection transition-colors"
              >
                {label}
              </a>
            ))}
          </div>
        </div>

        {/* Bottom row: attribution + source + legal */}
        <div className="border-t-[1px] border-ink-mid/20 pt-4 flex flex-col md:flex-row justify-between items-start gap-3">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-data-sm text-ink-muted">
            <span>
              Data sourced from{' '}
              <a
                href="https://data.open-contracting.org"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-ink-deep"
              >
                NOCOPO OCDS
              </a>
              ,{' '}
              <a
                href="https://projects.worldbank.org"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-ink-deep"
              >
                World Bank
              </a>
              ,{' '}
              <a
                href="https://tracka.ng"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-ink-deep"
              >
                Tracka
              </a>
              , and public records.
            </span>
          </div>

          <div className="flex gap-0 divide-x divide-ink-mid/40">
            <a
              href="https://github.com/k1ng0mar/openspends-ng"
              className="px-3 text-nav-label text-ink-muted hover:text-ink-deep transition-colors"
              target="_blank"
              rel="noopener noreferrer"
            >
              GITHUB
            </a>
            <span className="px-3 text-nav-label text-ink-muted">
              MIT
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}
