// GET /api/supermarkets — estado das integrações de preços (Continente, Pingo Doce, Lidl, Auchan)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { TARGET_SLUGS } from '@/lib/supermarkets/registry'

export async function GET() {
  try {
    const [markets, prices] = await Promise.all([
      db.supermarket.findMany({
        where: { slug: { in: [...TARGET_SLUGS] } },
        orderBy: { name: 'asc' },
      }),
      db.price.findMany({
        where: { supermarket: { slug: { in: [...TARGET_SLUGS] } } },
        select: { supermarketId: true, source: true, capturedAt: true },
      }),
    ])

    const agg = new Map<string, { count: number; last: Date | null; live: number }>()
    for (const p of prices) {
      const cur = agg.get(p.supermarketId) ?? { count: 0, last: null, live: 0 }
      cur.count += 1
      if (p.source === 'live') cur.live += 1
      if (!cur.last || p.capturedAt > cur.last) cur.last = p.capturedAt
      agg.set(p.supermarketId, cur)
    }

    return NextResponse.json({
      supermarkets: markets.map((m) => {
        const a = agg.get(m.id)
        return {
          slug: m.slug,
          name: m.name,
          website: m.website,
          color: m.color,
          priceCount: a?.count ?? 0,
          livePriceCount: a?.live ?? 0,
          lastSyncAt: a?.last ? a.last.toISOString() : null,
        }
      }),
    })
  } catch (e) {
    console.error('[supermarkets]', e)
    return NextResponse.json({ error: 'Erro ao carregar supermercados' }, { status: 500 })
  }
}
