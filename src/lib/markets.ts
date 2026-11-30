// FASE 2.3 — Helpers partilhados de mercados (apenas servidor)
import { db } from '@/lib/db'
import type { MarketMetaDTO, PreferencesDTO } from '@/lib/types'

export const FREE_SUPERMARKETS = ['Continente', 'Pingo Doce', 'Mercadona']

// Mercados elegíveis para o modo "Compra Ótima" (por ordem de apresentação)
export const OPTIMAL_MARKET_SLUGS = ['continente', 'mercadona', 'pingodoce', 'auchan']

export async function ensurePreferences(householdId: string) {
  return db.userPreferences.upsert({
    where: { householdId },
    update: {},
    create: { householdId },
  })
}

export async function serializePreferences(householdId: string): Promise<PreferencesDTO> {
  const prefs = await ensurePreferences(householdId)
  const preferred = prefs.preferredMarketId
    ? await db.supermarket.findUnique({ where: { id: prefs.preferredMarketId } })
    : null
  return {
    preferredMarketId: prefs.preferredMarketId,
    preferredMarketName: preferred?.name ?? null,
    showMarketHelp: prefs.showMarketHelp,
    showCartHelp: prefs.showCartHelp,
    showWeeklyListHelp: prefs.showWeeklyListHelp,
    showOptimalHelp: prefs.showOptimalHelp,
    showSavingsHelp: prefs.showSavingsHelp,
  }
}

export function serializeMarketMeta(
  m: {
    id: string
    name: string
    slug: string | null
    color: string | null
    website: string | null
    hasApi: boolean
    integrationPending: boolean
    deliveryFee: number
    minOrderValue: number
    distanceKm: number
  },
  connection?: { email: string | null; status: string; connectedAt: Date | null } | null,
): MarketMetaDTO {
  return {
    id: m.id,
    name: m.name,
    slug: m.slug,
    color: m.color,
    website: m.website,
    hasApi: m.hasApi,
    integrationPending: m.integrationPending,
    deliveryFee: m.deliveryFee,
    minOrderValue: m.minOrderValue,
    distanceKm: m.distanceKm,
    connectionStatus: connection?.status ?? 'desligado',
    connectionEmail: connection?.email ?? null,
    connectedAt: connection?.connectedAt ? connection.connectedAt.toISOString() : null,
  }
}

export async function loadMarketMetas(
  householdId: string,
): Promise<{ markets: MarketMetaDTO[]; prefs: PreferencesDTO }> {
  const [markets, connections, prefs] = await Promise.all([
    db.supermarket.findMany({ orderBy: { name: 'asc' } }),
    db.marketConnection.findMany({ where: { householdId } }),
    serializePreferences(householdId),
  ])
  const connByMarket = new Map(connections.map((c) => [c.supermarketId, c]))
  const metas = markets
    .map((m) => serializeMarketMeta(m, connByMarket.get(m.id)))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { markets: metas, prefs }
}
