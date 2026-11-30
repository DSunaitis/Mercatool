// Cliente API MercaTool AI

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || 'Erro inesperado')
    ;(err as Error & { code?: string; status?: number }).code = (data as { code?: string }).code
    ;(err as Error & { code?: string; status?: number }).status = res.status
    throw err
  }
  return data as T
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: <T>(url: string) => request<T>(url, { method: 'DELETE' }),
}

export function formatQty(qty: number): string {
  if (Number.isInteger(qty)) return String(qty)
  return qty.toLocaleString('pt-PT', { maximumFractionDigits: 2 })
}

export function formatEuro(v: number): string {
  return `${v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}€`
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' })
}

export function daysUntilExpiration(iso: string | null): number | null {
  if (!iso) return null
  const diff = new Date(iso).getTime() - Date.now()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

export const MEAL_TYPE_LABELS: Record<string, string> = {
  'pequeno-almoco': 'Pequeno-almoço',
  almoco: 'Almoço',
  jantar: 'Jantar',
  lanche: 'Lanche',
}

export const CATEGORY_FALLBACK_ICON = 'Package'
