"""
OpenSpends NG — Schema migration SQL for Supabase.

Run these SQL statements in Supabase Dashboard → SQL Editor
to add columns needed by the ingestion pipelines.
"""

MIGRATIONS_SQL = """
-- ============================================
-- 1. Add columns to projects table
--    Needed by: NOCOPO, World Bank, IATI, Tracka ingestors
-- ============================================
ALTER TABLE projects ADD COLUMN IF NOT EXISTS source_hash VARCHAR(64);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS external_id VARCHAR(200);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS sector VARCHAR(200);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS theme VARCHAR(200);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS commitment_usd DOUBLE PRECISION;
-- Note: embedding vector column should already exist from earlier setup

CREATE INDEX IF NOT EXISTS idx_project_source_hash ON projects(source_hash);
CREATE INDEX IF NOT EXISTS idx_project_external_id ON projects(external_id);

-- ============================================
-- 2. Add columns to contracts table
--    Needed by: NOCOPO OCDS ingestor
-- ============================================
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS procurement_method VARCHAR(50);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS location VARCHAR(200);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS state_id INTEGER REFERENCES states(id);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS source_hash VARCHAR(64);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS data_source VARCHAR(50);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_contract_source_hash ON contracts(source_hash);
CREATE INDEX IF NOT EXISTS idx_contract_state ON contracts(state_id);

-- ============================================
-- 3. Add columns to spending table
--    Needed by: IATI, GovSpend ingestors
-- ============================================
ALTER TABLE spending ADD COLUMN IF NOT EXISTS source_hash VARCHAR(64);
ALTER TABLE spending ADD COLUMN IF NOT EXISTS external_id VARCHAR(200);
CREATE INDEX IF NOT EXISTS idx_spending_external_id ON spending(external_id);

-- ============================================
-- 4. Create data_sources registry table
--    Tracks all external data sources
-- ============================================
CREATE TABLE IF NOT EXISTS data_sources (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    display_name VARCHAR(200),
    base_url VARCHAR(500),
    source_type VARCHAR(20),
    is_active BOOLEAN DEFAULT true,
    schedule VARCHAR(100),
    last_success_at TIMESTAMPTZ,
    last_run_at TIMESTAMPTZ,
    run_count INTEGER DEFAULT 0,
    fail_count INTEGER DEFAULT 0,
    config JSONB,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on data_sources
ALTER TABLE data_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read on data_sources"
    ON data_sources FOR SELECT USING (true);

-- ============================================
-- 5. Seed data_source registry entries
-- ============================================
INSERT INTO data_sources (name, display_name, base_url, source_type, is_active)
VALUES
    ('nocopo', 'NOCOPO (Federal)', 'https://data.open-contracting.org/en/publication/64', 'api', true),
    ('nocopo_ebonyi', 'NOCOPO (Ebonyi State)', 'https://data.open-contracting.org/en/publication/86', 'api', true),
    ('nocopo_anambra', 'NOCOPO (Anambra State)', 'https://data.open-contracting.org/en/publication/127', 'api', true),
    ('world_bank', 'World Bank Projects', 'https://search.worldbank.org/api/v2/projects', 'api', true),
    ('iati', 'IATI Datastore', 'https://datastore.codeforiati.org', 'api', true),
    ('openafrica', 'openAFRICA', 'https://open.africa', 'api', true),
    ('openstates', 'Open Nigerian States', 'https://openstates.ng', 'api', true),
    ('tracka', 'BudgIT Tracka', 'https://tracka.ng', 'scraper', true),
    ('gdi', 'GDI Defence Index', 'https://ti-defence.org/gdi', 'manual', true)
ON CONFLICT (name) DO NOTHING;
"""
