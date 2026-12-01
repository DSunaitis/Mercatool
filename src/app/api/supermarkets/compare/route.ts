// GET /api/supermarkets/compare?ingredients=ovos,leite,arroz
// Compara um conjunto de ingredientes nos 4 supermercados integrados:
// devolve cotações por ingrediente, melhor preço, cesto por supermercado e o mais barato.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { TARGET_SLUGS } from '@/lib/supermarkets/registry'
import { normalize } from '@/lib/supermarkets/http'

function effectivePrice(p: { price: number; promoPrice: number | null }): number {
  return p.promoPrice !== null && p.promoPrice < p.price ? p.promoPrice : p.price
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const raw = searchParams.get('ingredients') ?? ''
    const queries = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20)
    if (queries.length === 0) {
      return NextResponse.json(
        { error: 'Parâmetro ingredients obrigatório (ex.: ?ingredients=ovos,leite)' },
        { status: 400 },
      )
    }

    const markets = await db.supermarket.findMany({
      where: { slug: { in: [...TARGET_SLUGS] } },
      orderBy: { name: 'asc' },
    })

    const all = await db.ingredient.findMany({
      include: { prices: { where: { supermarket: { slug: { in: [...TARGET_SLUGS] } } } } },
    })

    const rows = queries.map((q) => {
      const nq = normalize(q)
      const ing =
        all.find((i) => i.id === q) ??
        all.find((i) => normalize(i.name) === nq) ??
        all.find((i) => normalize(i.name).includes(nq)) ??
        null

      if (!ing) {
        return { ingredient: q, ingredientId: null, quotes: [], best: null, missing: markets.map((m) => m.slug) }
      }

      const byMarket = new Map(ing.prices.map((p) => [p.supermarketId, p]))
      const quotes = markets
        .filter((m) => byMarket.has(m.id))
        .map((m) => {
          const p = byMarket.get(m.id)!
          return {
            supermarket: m.name,
            slug: m.slug,
            price: p.price,
            promoPrice: p.promoPrice,
            promotion: p.promotion,
            productName: p.productName,
            unit: p.unit,
            unitPrice: p.unitPrice,
            source: p.source,
            capturedAt: p.capturedAt.toISOString(),
          }
        })
        .sort((a, b) => effectivePrice(a) - effectivePrice(b))

      const missing = markets.filter((m) => !byMarket.has(m.id)).map((m) => m.slug)
      const bestQ = quotes[0]
      return {
        ingredient: ing.name,
        ingredientId: ing.id,
        quotes,
        best: bestQ
          ? { slug: bestQ.slug, supermarket: bestQ.supermarket, price: effectivePrice(bestQ) }
          : null,
        missing,
      }
    })

    // Cesto por supermercado (preço efetivo por ingrediente encontrado)
    const basket = markets.map((m) => {
      let total = 0
      let matched = 0
      for (const row of rows) {
        const quote = row.quotes.find((q) => q.slug === m.slug)
        if (quote) {
          total += effectivePrice(quote)
          matched += 1
        }
      }
      return {
        slug: m.slug,
        supermarket: m.name,
        total: Math.round(total * 100) / 100,
        matched,
        missing: rows.length - matched,
      }
    })
    basket.sort((a, b) => a.total - b.total)

    const cheapest = basket.find((b) => b.matched === rows.length) ?? basket[0] ?? null

    return NextResponse.json({
      queriedAt: new Date().toISOString(),
      ingredients: rows,
      basket,
      cheapest,
    })
  } catch (e) {
    console.error('[supermarkets/compare]', e)
    return NextResponse.json({ error: 'Erro ao comparar preços' }, { status: 500 })
  }
}
