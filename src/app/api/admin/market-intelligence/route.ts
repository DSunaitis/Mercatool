// GET /api/admin/market-intelligence — Inteligência de Mercado (RBAC: admin via sessão)
// Avaliação dos mercados mais listados na plataforma:
//  - aparições em listas de compras (ativas + semanais)
//  - utilizadores ligados a cada mercado
//  - "melhor preço" — em quantos produtos cada mercado é o mais barato
//  - índice de preço (100 = média da plataforma) e cobertura do catálogo
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, trackAdminAccess } from '@/lib/admin-guard'
import type { MarketIntelDTO, MarketIntelRowDTO } from '@/lib/types'

export async function GET(req: Request) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response
    trackAdminAccess(guard.userId, '/api/admin/market-intelligence')

    const [markets, prices, listCounts, connections, items] = await Promise.all([
      db.supermarket.findMany({ orderBy: { name: 'asc' } }),
      db.price.findMany({ select: { ingredientId: true, supermarketId: true, price: true } }),
      db.shoppingList.groupBy({ by: ['marketId'], _count: { _all: true } }),
      db.marketConnection.groupBy({
        by: ['supermarketId'],
        where: { status: 'ligado' },
        _count: { _all: true },
      }),
      db.shoppingItem.findMany({
        include: { ingredient: { select: { name: true } } },
      }),
    ])

    const listByMarket = new Map<string, number>()
    for (const l of listCounts) {
      if (l.marketId) listByMarket.set(l.marketId, l._count._all)
    }
    const connectedByMarket = new Map<string, number>()
    for (const c of connections) connectedByMarket.set(c.supermarketId, c._count._all)

    // "Melhor preço": por ingrediente, qual mercado tem o menor preço
    const totalIngredients = await db.ingredient.count()
    const priceByIng = new Map<string, Map<string, number>>()
    for (const p of prices) {
      let byMarket = priceByIng.get(p.ingredientId)
      if (!byMarket) {
        byMarket = new Map()
        priceByIng.set(p.ingredientId, byMarket)
      }
      byMarket.set(p.supermarketId, p.price)
    }
    const bestPriceWins = new Map<string, number>()
    const marketPriceSum = new Map<string, { sum: number; count: number }>()
    let globalSum = 0
    let globalCount = 0
    for (const [, byMarket] of priceByIng) {
      let minId: string | null = null
      let minVal = Number.POSITIVE_INFINITY
      for (const [supId, price] of byMarket) {
        const cur = marketPriceSum.get(supId) ?? { sum: 0, count: 0 }
        cur.sum += price
        cur.count += 1
        marketPriceSum.set(supId, cur)
        globalSum += price
        globalCount += 1
        if (price < minVal) {
          minVal = price
          minId = supId
        }
      }
      if (minId) bestPriceWins.set(minId, (bestPriceWins.get(minId) ?? 0) + 1)
    }

    const rows: MarketIntelRowDTO[] = markets.map((m) => {
      const sum = marketPriceSum.get(m.id)
      const avg = sum && sum.count > 0 ? sum.sum / sum.count : 0
      const globalAvg = globalCount > 0 ? globalSum / globalCount : 0
      return {
        marketId: m.id,
        name: m.name,
        slug: m.slug,
        color: m.color,
        listAppearances: listByMarket.get(m.id) ?? 0,
        connectedUsers: connectedByMarket.get(m.id) ?? 0,
        bestPriceWins: bestPriceWins.get(m.id) ?? 0,
        priceIndex: globalAvg > 0 && avg > 0 ? Math.round((avg / globalAvg) * 1000) / 10 : 100,
        coverage: totalIngredients > 0 ? Math.round(((sum?.count ?? 0) / totalIngredients) * 100) : 0,
        avgBasket: sum ? Math.round(sum.sum * 100) / 100 : 0,
      }
    })

    const totalLists = rows.reduce((a, r) => a + r.listAppearances, 0)
    // Ranking: mercados mais listados primeiro, depois wins de melhor preço
    rows.sort(
      (a, b) =>
        b.listAppearances - a.listAppearances ||
        b.bestPriceWins - a.bestPriceWins ||
        a.priceIndex - b.priceIndex,
    )

    // Produtos mais listados em todas as listas da plataforma
    const prodCount = new Map<string, number>()
    for (const it of items) {
      prodCount.set(it.ingredient.name, (prodCount.get(it.ingredient.name) ?? 0) + 1)
    }
    const topListedProducts = [...prodCount.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)

    const leader = rows[0]
    const cheapestIdx = [...rows].filter((r) => r.coverage > 50).sort((a, b) => a.priceIndex - b.priceIndex)[0]
    const insight = leader
      ? `${leader.name} lidera com ${leader.listAppearances} aparições em listas e ${leader.bestPriceWins} melhores preços.` +
        (cheapestIdx && cheapestIdx.marketId !== leader.marketId
          ? ` Em preço médio, ${cheapestIdx.name} é o mais económico (índice ${cheapestIdx.priceIndex}).`
          : '')
      : 'Sem dados de listas suficientes para gerar insights.'

    const dto: MarketIntelDTO = {
      generatedAt: new Date().toISOString(),
      totalLists,
      markets: rows,
      topListedProducts,
      insight,
    }
    return NextResponse.json(dto)
  } catch (e) {
    console.error('[admin/market-intelligence]', e)
    return NextResponse.json({ error: 'Erro ao carregar inteligência de mercado' }, { status: 500 })
  }
}
