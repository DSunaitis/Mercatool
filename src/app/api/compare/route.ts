// GET /api/compare — FASE 2.3 Passos 2/3/4: comparação automática multi-mercado
// Matriz produto × mercado, ranking global ("MELHOR MERCADO PARA ESTA COMPRA"),
// produtos críticos (mais caro / mais barato / maior diferença) e sugestão IA.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadMarketMetas } from '@/lib/markets'
import { effectivePrice, getOrCreateWeeklyList } from '@/lib/weekly'
import type {
  CompareCellDTO,
  CompareDTO,
  CompareRankingRowDTO,
  CompareRowDTO,
  CriticalProductDTO,
} from '@/lib/types'

const eur = (v: number): string => `${v.toFixed(2).replace('.', ',')}€`

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const hh = await db.household.findUnique({ where: { id: householdId }, include: { user: true } })
    if (!hh) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    // Comparador completo: todos os mercados, aberto a todos os utilizadores
    const { markets: allMarkets, prefs } = await loadMarketMetas(householdId)
    const included = allMarkets

    // Artigos: lista semanal da FASE 2.3 → fallback lista ativa → ingredientes com preços
    const weekly = await getOrCreateWeeklyList(householdId)
    let rowsSource = weekly.items.map((i) => ({
      ingredientId: i.ingredientId,
      name: i.ingredient.name,
      unit: i.unit,
      quantity: i.quantity,
    }))
    if (rowsSource.length === 0) {
      const active = await db.shoppingList.findFirst({
        where: { householdId, status: 'ativa' },
        include: { items: { include: { ingredient: true } } },
      })
      rowsSource = (active?.items ?? []).map((i) => ({
        ingredientId: i.ingredientId,
        name: i.ingredient.name,
        unit: i.unit,
        quantity: i.quantity,
      }))
    }
    if (rowsSource.length === 0) {
      const withPrices = await db.ingredient.findMany({
        where: { prices: { some: {} } },
        include: { prices: { include: { supermarket: true } } },
        orderBy: { name: 'asc' },
        take: 12,
      })
      rowsSource = withPrices.map((i) => ({ ingredientId: i.id, name: i.name, unit: i.unit, quantity: 1 }))
    }

    const marketIds = included.map((m) => m.id)
    const marketNameById = new Map(included.map((m) => [m.id, m.name]))

    // Preços de todos os ingredientes relevantes
    const ids = [...new Set(rowsSource.map((r) => r.ingredientId))]
    const priceRows = ids.length
      ? await db.price.findMany({
          where: { ingredientId: { in: ids }, supermarketId: { in: marketIds } },
        })
      : []
    const pricesByIng = new Map<string, Map<string, { price: number; promo: string | null; source: string }>>()
    for (const p of priceRows) {
      let m = pricesByIng.get(p.ingredientId)
      if (!m) {
        m = new Map()
        pricesByIng.set(p.ingredientId, m)
      }
      m.set(p.supermarketId, { price: effectivePrice(p), promo: p.promotion, source: p.source })
    }

    // Matriz
    const rows: CompareRowDTO[] = rowsSource
      .map((r) => {
        const pm = pricesByIng.get(r.ingredientId) ?? new Map()
        const prices: Record<string, CompareCellDTO | null> = {}
        for (const mid of marketIds) {
          const cell = pm.get(mid)
          prices[mid] = cell ? { price: cell.price, promo: cell.promo, source: cell.source } : null
        }
        const valid = Object.entries(prices).filter(([, v]) => v != null) as [string, CompareCellDTO][]
        const best = valid.length
          ? valid.reduce((a, b) => (b[1].price < a[1].price ? b : a))
          : null
        const min = best ? Math.min(...valid.map(([, v]) => v.price)) : null
        const max = best ? Math.max(...valid.map(([, v]) => v.price)) : null
        return {
          ingredientId: r.ingredientId,
          name: r.name,
          unit: r.unit,
          quantity: r.quantity,
          prices,
          bestMarketId: best ? best[0] : null,
          bestPrice: best ? best[1].price : null,
          minPrice: min,
          maxPrice: max,
          diff: min != null && max != null ? Math.round((max - min) * 100) / 100 : 0,
          lineTotal: best ? Math.round(best[1].price * r.quantity * 100) / 100 : 0,
        }
      })
      .sort((a, b) => b.lineTotal - a.lineTotal)

    // Ranking global por mercado
    const ranking: CompareRankingRowDTO[] = included
      .map((m) => {
        let total = 0
        let missing = 0
        for (const r of rows) {
          const cell = r.prices[m.id]
          if (cell) total += cell.price * r.quantity
          else missing += 1
        }
        return {
          marketId: m.id,
          name: m.name,
          color: m.color,
          total: Math.round(total * 100) / 100,
          missing,
          diffFromBest: 0,
          diffPct: 0,
        }
      })
      .sort((a, b) => a.total - b.total)
    const bestTotal = ranking[0]?.total ?? 0
    for (const r of ranking) {
      r.diffFromBest = Math.round((r.total - bestTotal) * 100) / 100
      r.diffPct = bestTotal > 0 ? Math.round(((r.total - bestTotal) / bestTotal) * 1000) / 10 : 0
    }

    // Produtos críticos (entre os que têm preço em ≥ 1 mercado)
    const pricedRows = rows.filter((r) => r.bestPrice != null)
    const toCritical = (r: CompareRowDTO): CriticalProductDTO => {
      let minMarket: string | null = null
      let maxMarket: string | null = null
      for (const [mid, cell] of Object.entries(r.prices)) {
        if (!cell) continue
        if (cell.price === r.minPrice) minMarket = marketNameById.get(mid) ?? null
        if (cell.price === r.maxPrice) maxMarket = marketNameById.get(mid) ?? null
      }
      return {
        ingredientId: r.ingredientId,
        name: r.name,
        unit: r.unit,
        min: r.minPrice ?? 0,
        max: r.maxPrice ?? 0,
        diff: r.diff,
        minMarket,
        maxMarket,
      }
    }
    const mostExpensive =
      pricedRows.length > 0
        ? toCritical(pricedRows.reduce((a, b) => (b.maxPrice! > a.maxPrice! ? b : a)))
        : null
    const cheapest =
      pricedRows.length > 0
        ? toCritical(pricedRows.reduce((a, b) => (b.bestPrice! < a.bestPrice! ? b : a)))
        : null
    const biggestSpread =
      pricedRows.length > 0
        ? toCritical(pricedRows.reduce((a, b) => (b.diff > a.diff ? b : a)))
        : null

    const basketTotal = Math.round(rows.reduce((a, r) => a + r.lineTotal, 0) * 100) / 100

    // Sugestão determinística (IA enriquece via /api/ai/insight)
    const top = ranking[0]
    const worst = ranking[ranking.length - 1]
    const spread = biggestSpread
    let suggestion = ''
    if (top && worst && top.marketId !== worst.marketId && worst.total > 0) {
      suggestion = `O ${top.name} é o mercado mais económico para esta compra: ${eur(top.total)}, ${eur(ranking[ranking.length - 1].total - top.total)} menos do que no ${worst.name}.`
    } else if (top) {
      suggestion = `O ${top.name} apresenta o melhor custo total para esta compra: ${eur(top.total)}.`
    }
    if (spread && spread.diff > 0.5) {
      suggestion += ` O produto com maior diferença de preço é ${spread.name} (${eur(spread.diff)} entre mercados) — vale a pena comparar antes de comprar.`
    }
    if (top && top.missing > 0) {
      suggestion += ` Nota: ${top.missing} ${top.missing === 1 ? 'artigo sem preço' : 'artigos sem preços'} no ${top.name}.`
    }

    const payload: CompareDTO = {
      queriedAt: new Date().toISOString(),
      markets: included,
      rows,
      ranking,
      mostExpensive,
      cheapest,
      biggestSpread,
      suggestion,
      basketTotal,
    }
    return NextResponse.json({ ...payload, preferredMarketId: prefs.preferredMarketId })
  } catch (e) {
    console.error('[compare]', e)
    return NextResponse.json({ error: 'Erro ao comparar preços' }, { status: 500 })
  }
}
