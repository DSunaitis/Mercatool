// Serviço de sincronização de preços: executa os providers live e grava no banco
// Estratégia: mercados em paralelo; dentro de cada mercado, ingredientes com
// concorrência limitada; TTL em memória para não marteladar os sites dos mercados.

import { db } from '@/lib/db'
import { getProvider, TARGET_SLUGS } from './registry'
import type { ProviderProduct, SupermarketProvider } from './types'
import { scoreMatch } from './http'

const SYNC_TTL_MS = 15 * 60 * 1000
const CONCURRENCY = 4
const MAX_INGREDIENTS = 20

const lastFetchAt = new Map<string, number>()

export interface SyncOptions {
  ingredientIds?: string[]
  supermarketSlug?: string
}

export interface SyncIngredientOutcome {
  ingredientId: string
  updated: boolean
  cached: boolean
  found: boolean
}

export interface SyncMarketOutcome {
  slug: string
  name: string
  ok: boolean
  updated: number
  notFound: number
  cachedSkipped: number
  reason?: string
}

export interface SyncSummary {
  syncedAt: string
  durationMs: number
  results: SyncMarketOutcome[]
}

function chunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

// Escolhe o produto mais afim ao ingrediente (ordem de relevância do site como desempate)
function pickBest(products: ProviderProduct[], query: string): ProviderProduct | null {
  let best: { p: ProviderProduct; score: number } | null = null
  for (const p of products) {
    const score = scoreMatch(p.productName, p.brand ?? null, query)
    if (score === 0) continue
    if (!best || score > best.score) best = { p, score }
  }
  return best?.p ?? null
}

async function syncIngredient(
  market: { id: string; slug: string | null; name: string },
  provider: SupermarketProvider,
  ing: { id: string; name: string },
): Promise<SyncIngredientOutcome> {
  const key = `${provider.slug}:${ing.id}`
  const last = lastFetchAt.get(key) ?? 0
  if (Date.now() - last < SYNC_TTL_MS) {
    return { ingredientId: ing.id, updated: false, cached: true, found: false }
  }

  const res = await provider.search(ing.name)
  if (!res.ok) throw new Error(res.reason ?? 'fonte indisponível')
  lastFetchAt.set(key, Date.now())

  const best = pickBest(res.products, ing.name)
  if (!best) return { ingredientId: ing.id, updated: false, cached: false, found: false }

  const previous = await db.price.findUnique({
    where: { ingredientId_supermarketId: { ingredientId: ing.id, supermarketId: market.id } },
  })

  await db.price.upsert({
    where: {
      ingredientId_supermarketId: {
        ingredientId: ing.id,
        supermarketId: market.id,
      },
    },
    update: {
      price: best.price,
      productName: best.productName,
      unit: best.unit ?? null,
      unitPrice: best.unitPrice ?? null,
      unitPriceBasis: best.unitPriceBasis ?? null,
      promotion: best.promotion ?? null,
      promoPrice: best.oldPrice && best.oldPrice > best.price ? best.price : null,
      productUrl: best.productUrl ?? null,
      imageUrl: best.imageUrl ?? null,
      source: 'live',
      capturedAt: new Date(),
    },
    create: {
      ingredientId: ing.id,
      supermarketId: market.id,
      price: best.price,
      productName: best.productName,
      unit: best.unit ?? null,
      unitPrice: best.unitPrice ?? null,
      unitPriceBasis: best.unitPriceBasis ?? null,
      promotion: best.promotion ?? null,
      promoPrice: best.oldPrice && best.oldPrice > best.price ? best.price : null,
      productUrl: best.productUrl ?? null,
      imageUrl: best.imageUrl ?? null,
      source: 'live',
    },
  })

  // Event Sourcing (Retail Intelligence): mudança de preço ao nível da plataforma
  if (previous && Math.abs(previous.price - best.price) > 0.005) {
    await db.domainEvent.create({
      data: {
        householdId: null,
        type: 'price_changed',
        aggregateType: 'price',
        aggregateId: previous.id,
        payload: JSON.stringify({
          ingredient: ing.name,
          market: market.name,
          oldPrice: previous.price,
          newPrice: best.price,
          delta: Math.round((best.price - previous.price) * 100) / 100,
          promotion: best.promotion ?? null,
        }),
      },
    })
  }

  return { ingredientId: ing.id, updated: true, cached: false, found: true }
}

async function syncMarket(
  market: { id: string; slug: string | null; name: string },
  provider: SupermarketProvider,
  ingredients: { id: string; name: string }[],
): Promise<SyncMarketOutcome> {
  const outcome: SyncMarketOutcome = {
    slug: market.slug ?? market.name,
    name: market.name,
    ok: true,
    updated: 0,
    notFound: 0,
    cachedSkipped: 0,
  }
  let firstError: string | null = null
  let attempted = 0

  for (const batch of chunks(ingredients, CONCURRENCY)) {
    const settled = await Promise.allSettled(
      batch.map((ing) => syncIngredient(market, provider, ing)),
    )
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        const o = r.value
        if (o.cached) outcome.cachedSkipped++
        else if (o.updated) outcome.updated++
        else outcome.notFound++
        attempted++
      } else if (!firstError) {
        firstError = r.reason instanceof Error ? r.reason.message : 'erro desconhecido'
        attempted++
      }
    }
  }

  if (outcome.updated === 0 && firstError) {
    outcome.ok = false
    outcome.reason = firstError
  } else if (outcome.updated === 0 && outcome.cachedSkipped === 0 && attempted > 0) {
    outcome.ok = false
    outcome.reason = 'sem correspondências nas fontes'
  }
  return outcome
}

export async function syncPrices(opts: SyncOptions = {}): Promise<SyncSummary> {
  const started = Date.now()
  const slugFilter =
    opts.supermarketSlug && (TARGET_SLUGS as readonly string[]).includes(opts.supermarketSlug)
      ? opts.supermarketSlug
      : null

  const [markets, ingredients] = await Promise.all([
    db.supermarket.findMany({
      where: slugFilter ? { slug: slugFilter } : { slug: { in: [...TARGET_SLUGS] } },
    }),
    db.ingredient.findMany({
      where: opts.ingredientIds?.length
        ? { id: { in: opts.ingredientIds } }
        : { prices: { some: {} } },
      take: MAX_INGREDIENTS,
      orderBy: { name: 'asc' },
    }),
  ])

  const settled = await Promise.allSettled(
    markets.map((market) => {
      const provider = getProvider(market.slug)
      if (!provider) {
        return Promise.resolve({
          slug: market.slug ?? market.name,
          name: market.name,
          ok: false,
          updated: 0,
          notFound: 0,
          cachedSkipped: 0,
          reason: 'sem integração',
        } satisfies SyncMarketOutcome)
      }
      return syncMarket(market, provider, ingredients)
    }),
  )

  const results: SyncMarketOutcome[] = settled.map((s, i) => {
    if (s.status === 'fulfilled') return s.value
    const market = markets[i]
    return {
      slug: market?.slug ?? '?',
      name: market?.name ?? '?',
      ok: false,
      updated: 0,
      notFound: 0,
      cachedSkipped: 0,
      reason: s.reason instanceof Error ? s.reason.message : 'erro desconhecido',
    }
  })

  return {
    syncedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    results,
  }
}

// Limpa o TTL cache (útil para testes)
export function resetSyncCache(): void {
  lastFetchAt.clear()
}

export type { SyncOptions }
