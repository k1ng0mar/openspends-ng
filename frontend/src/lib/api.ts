import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/v1'

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

// ── Type Definitions ──

export interface State {
  id: number
  name: string
  code: string
  capital: string | null
  region: string | null
}

export interface MDA {
  id: number
  name: string
  code: string | null
  level: string | null
  state_id: number | null
  lga_id: number | null
  parent_id: number | null
  ncoa_sector: string | null
}

export interface Project {
  id: number
  title: string
  mda_id: number | null
  mda_name?: string
  state_id: number
  state?: string
  lga_id: number | null
  contractor: string | null
  start_date: string | null
  end_date: string | null
  status: string
  budget_allocated: number | null
  spent: number | null
  latitude: number | null
  longitude: number | null
  source: string | null
}

export interface Budget {
  id: number
  mda_id: number
  year_id: number
  season: string
  approved: number | null
  revised: number | null
  estimated: number | null
  spent: number | null
  variance_pct: number | null
  source_url: string | null
}

export interface Spending {
  id: number
  mda_id: number
  beneficiary: string | null
  purpose: string | null
  amount: number
  date: string
  reference: string | null
  latitude: number | null
  longitude: number | null
  source: string | null
}

export interface GeoFeature {
  type: 'Feature'
  geometry: {
    type: 'Point'
    coordinates: [number, number]
  }
  properties: {
    id: number
    title: string
    status: string
    budget_allocated: number | null
    spent: number | null
    state_id: number
  }
}

export interface VarianceDataPoint {
  year: number
  mda_id: number
  mda_name: string
  budgeted: number
  spent: number
  variance_pct: number
}

export interface GeographicPoint {
  state_id: number
  state_name: string
  total_budgeted: number
  total_spent: number
  project_count: number
}

// ── API Functions ──

export async function fetchStates(): Promise<State[]> {
  const { data } = await api.get<State[]>('/states')
  return data
}

export async function fetchMDAs(params?: {
  level?: string
  state_id?: number
  ncoa_sector?: string
  page?: number
  page_size?: number
}): Promise<MDA[]> {
  const { data } = await api.get<MDA[]>('/mdas', { params })
  return data
}

export async function fetchMDA(id: number): Promise<MDA> {
  const { data } = await api.get<MDA>(`/mdas/${id}`)
  return data
}

export async function fetchProjects(params?: {
  source?: string
  state_id?: number
  lga_id?: number
  status?: string
  mda_id?: number
  year?: number
  has_location?: boolean
  format?: 'json' | 'geojson'
  page?: number
  page_size?: number
}): Promise<Project[]> {
  const { data } = await api.get<Project[]>('/projects', { params })
  return data
}

export async function fetchProjectsGeoJSON(params?: {
  state_id?: number
  status?: string
  mda_id?: number
  year?: number
}): Promise<{ type: 'FeatureCollection'; features: GeoFeature[] }> {
  const { data } = await api.get('/projects', {
    params: { ...params, format: 'geojson' },
  })
  return data
}

export async function fetchProject(id: number): Promise<Project> {
  const { data } = await api.get<Project>(`/projects/${id}`)
  return data
}

export async function fetchBudgets(params?: {
  mda_id?: number
  state_id?: number
  year?: number
}): Promise<Budget[]> {
  const { data } = await api.get<Budget[]>('/budgets', { params })
  return data
}

export async function fetchSpending(params?: {
  mda_id?: number
  state_id?: number
  amount_min?: number
  date_from?: string
  date_to?: string
  page?: number
  page_size?: number
}): Promise<Spending[]> {
  const { data } = await api.get<Spending[]>('/spending', { params })
  return data
}

export async function fetchBudgetSpendingVariance(params?: {
  mda_id?: number
  year?: number
  state_id?: number
}): Promise<{ data: VarianceDataPoint[] }> {
  const { data } = await api.get('/analytics/budget-spending-variance', { params })
  return data
}

export async function fetchGeographicData(params?: {
  year?: number
  type?: 'spent' | 'budgeted' | 'project_count'
  level?: 'state' | 'lga'
}): Promise<{ type: 'FeatureCollection'; features: [] }> {
  const { data } = await api.get('/analytics/geographic', { params })
  return data
}

// ── Helpers ──

export function formatNaira(amount: number | null | undefined): string {
  if (amount == null) return '-'
  if (amount >= 1_000_000_000_000) return `₦${(amount / 1_000_000_000_000).toFixed(2)}T`
  if (amount >= 1_000_000_000) return `₦${(amount / 1_000_000_000).toFixed(1)}B`
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`
  return `₦${amount.toLocaleString()}`
}

export function formatCompact(amount: number | null | undefined): string {
  if (amount == null) return '-'
  if (amount >= 1_000_000_000_000) return `${(amount / 1_000_000_000_000).toFixed(1)}T`
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(0)}B`
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(0)}M`
  return amount.toLocaleString()
}

export function statusColor(status: string): string {
  switch (status) {
    case 'completed': return 'text-forest'
    case 'in_progress': return 'text-ink-deep'
    case 'abandoned': return 'text-oxblood'
    case 'not_started': return 'text-ink-muted'
    default: return 'text-ink-muted'
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'completed': return 'Completed'
    case 'in_progress': return 'In Progress'
    case 'abandoned': return 'Abandoned'
    case 'not_started': return 'Not Started'
    default: return status
  }
}

// Nigeria states lookup: maps state_id to state name
const NIGERIA_STATES: Record<number, string> = {
  1: 'Abia', 2: 'Adamawa', 3: 'Akwa Ibom', 4: 'Anambra',
  5: 'Bauchi', 6: 'Bayelsa', 7: 'Benue', 8: 'Borno',
  9: 'Cross River', 10: 'Delta', 11: 'Ebonyi', 12: 'Edo',
  13: 'Ekiti', 14: 'Enugu', 15: 'Gombe', 16: 'Imo',
  17: 'Jigawa', 18: 'Kaduna', 19: 'Kano', 20: 'Katsina',
  21: 'Kebbi', 22: 'Kogi', 23: 'Kwara', 24: 'Lagos',
  25: 'Nasarawa', 26: 'Niger', 27: 'Ogun', 28: 'Ondo',
  29: 'Osun', 30: 'Oyo', 31: 'Plateau', 32: 'Rivers',
  33: 'Sokoto', 34: 'Taraba', 35: 'Zamfara', 36: 'FCT Abuja',
}

export function stateName(stateId: number | null | undefined): string {
  if (stateId == null) return '-'
  return NIGERIA_STATES[stateId] || `State ${stateId}`
}

// ── Contract types ──

export interface Contract {
  id: number
  ocid: string | null
  title: string | null
  mda_id: number | null
  amount: number | null
  status: string | null
  award_date: string | null
  supplier: string | null
  procurement_method: string | null
  location: string | null
  state_id: number | null
  data_source: string | null
  source_hash: string | null
}

export interface ContractStats {
  total_contracts: number
  total_amount: number | null
  avg_amount: number | null
  max_amount: number | null
  source_breakdown: { source: string; count: number }[]
  status_breakdown: { status: string; count: number }[]
}

export async function fetchContracts(params?: {
  state_id?: number
  mda_id?: number
  status?: string
  data_source?: string
  amount_min?: number
  amount_max?: number
  search?: string
  page?: number
  page_size?: number
  sort_by?: string
  sort_order?: string
}): Promise<Contract[]> {
  const { data } = await api.get<Contract[]>('/contracts/', { params })
  return data
}

export async function fetchContractStats(): Promise<ContractStats> {
  const { data } = await api.get<ContractStats>('/contracts/stats')
  return data
}

export async function fetchContract(id: number): Promise<Contract> {
  const { data } = await api.get<Contract>(`/contracts/${id}`)
  return data
}

export interface ProjectStats {
  total_projects: number
  total_budget: number | null
  source_breakdown: { source: string; count: number }[]
}

export async function fetchProjectStats(): Promise<ProjectStats> {
  const { data } = await api.get<ProjectStats>('/projects/stats')
  return data
}

export function sourceUrl(source: string, externalId?: string | null): string | null {
  switch (source) {
    case 'NOCOPO':
      if (externalId) return `https://www.open-contracting.org/data/${externalId}`
      return 'https://data.open-contracting.org/en/publication/64/'
    case 'World Bank':
      if (externalId) return `https://projects.worldbank.org/en/projects-operations/project-detail/${externalId}`
      return 'https://projects.worldbank.org/en/projects-operations/projects-tab?countrycode_exact=NG'
    case 'budget_office':
      return 'https://www.budgetoffice.gov.ng/'
    case 'tracka':
      return 'https://tracka.ng/'
    default:
      return null
  }
}
