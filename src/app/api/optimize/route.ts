// POST /api/optimize — FASE 2.3: modo "Compra Ótima"
// Distribui os artigos da lista semanal por Continente/Mercadona/Pingo Doce/Auchan
// minimizando o custo total (preços + portes OU combustível + distância),
// respeitando o valor mínimo de encomenda em modo entrega.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { OPTIMAL_MARKET_SLUGS, ensurePreferences } from '@/lib/markets'
import { solveOptimalPurchase, type OptimizeItem, type OptimizeMarket } from '@/lib/optimizer'
import { effectivePrice, getOrCreateWeeklyList } from '@/lib/weekly'
import type { OptimalMode, OptimalResultDTO } from '@/lib/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      mode?: OptimalMode
      fuelPerKm?: number
      maxMarkets?: number
      marketIds?: string[]
      distances?: Record<string, number>
    }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const hh = await db.household.findUnique({ where: { id: body.householdId }, include: { user: true } })
    if (!hh) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const mode: OptimalMode = body.mode === 'recolha' ? 'recolha' : 'entrega'
    const fuelPerKm = Math.min(2, Math.max(0.05, Number(body.fuelPerKm) || 0.35))
    const maxMarkets = Math.min(4, Math.max(1, Math.round(Number(body.maxMarkets) || 4)))

    const [allMarkets, prefs, weekly] = await Promise.all([
      db.supermarket.findMany({ orderBy: { name: 'asc' } }),
      ensurePreferences(body.householdId),
      getOrCreateWeeklyList(body.householdId),
    ])

    // Mercados candidatos: os 4 elegíveis (ou os que o utilizador escolher entre eles)
    const eligible = allMarkets.filter(
      (m) => OPTIMAL_MARKET_SLUGS.includes(m.slug ?? '') && !m.integrationPending,
    )
    let selected = eligible
    if (Array.isArray(body.marketIds) && body.marketIds.length > 0) {
      const wanted = new Set(body.marketIds)
      selected = eligible.filter((m) => wanted.has(m.id))
    }
    if (selected.length === 0) {
      return NextResponse.json(
        { ok: false, reason: 'Selecione pelo menos um mercado.', groups: [], scenarios: [] } satisfies OptimalResultDTO,
      )
    }

    const marketParams: OptimizeMarket[] = selected.map((m) => ({
      id: m.id,
      name: m.name,
      slug: m.slug,
      color: m.color,
      deliveryFee: m.deliveryFee,
      minOrderValue: m.minOrderValue,
      distanceKm: Math.min(60, Math.max(0.1, body.distances?.[m.id] ?? m.distanceKm)),
    }))

    // Artigos da lista semanal (não verificados)
    const sourceItems = weekly.items.filter((i) => !i.checked && i.quantity > 0)
    const ids = [...new Set(sourceItems.map((i) => i.ingredientId))]
    const priceRows = ids.length
      ? await db.price.findMany({
          where: { ingredientId: { in: ids }, supermarketId: { in: marketParams.map((m) => m.id) } },
        })
      : []
    const pricesByIng = new Map<string, Record<string, number | null>>()
    for (const p of priceRows) {
      const rec = pricesByIng.get(p.ingredientId) ?? {}
      rec[p.supermarketId] = effectivePrice(p)
      pricesByIng.set(p.ingredientId, rec)
    }

    const items: OptimizeItem[] = sourceItems.map((i) => {
      const prices: Record<string, number | null> = {}
      for (const m of marketParams) prices[m.id] = pricesByIng.get(i.ingredientId)?.[m.id] ?? null
      return {
        ingredientId: i.ingredientId,
        name: i.ingredient.name,
        unit: i.unit,
        quantity: i.quantity,
        prices,
      }
    })

    const result = solveOptimalPurchase(items, marketParams, {
      mode,
      fuelPerKm,
      maxMarkets,
      marketIds: marketParams.map((m) => m.id),
      preferredMarketId: prefs.preferredMarketId,
    })
    return NextResponse.json(result)
  } catch (e) {
    console.error('[optimize]', e)
    return NextResponse.json({ error: 'Erro ao calcular a compra ótima' }, { status: 500 })
  }
}
