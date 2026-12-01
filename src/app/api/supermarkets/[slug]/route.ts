// GET /api/supermarkets/[slug] — detalhe de um supermercado integrado + preços
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isSupermarketSlug } from '@/lib/supermarkets/types'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params
    if (!isSupermarketSlug(slug)) {
      return NextResponse.json(
        { error: 'Supermercado não suportado. Integrações: continente, pingodoce, lidl, auchan' },
        { status: 404 },
      )
    }

    const market = await db.supermarket.findUnique({ where: { slug } })
    if (!market) return NextResponse.json({ error: 'Supermercado não encontrado' }, { status: 404 })

    const prices = await db.price.findMany({
      where: { supermarketId: market.id },
      include: { ingredient: true },
      orderBy: [{ source: 'desc' }, { ingredient: { name: 'asc' } }],
    })

    const lastSync = prices.reduce<Date | null>(
      (acc, p) => (!acc || p.capturedAt > acc ? p.capturedAt : acc),
      null,
    )

    return NextResponse.json({
      slug: market.slug,
      name: market.name,
      website: market.website,
      color: market.color,
      priceCount: prices.length,
      livePriceCount: prices.filter((p) => p.source === 'live').length,
      lastSyncAt: lastSync ? lastSync.toISOString() : null,
      prices: prices.map((p) => ({
        ingredientId: p.ingredientId,
        ingredient: p.ingredient.name,
        price: p.price,
        productName: p.productName,
        unit: p.unit,
        unitPrice: p.unitPrice,
        unitPriceBasis: p.unitPriceBasis,
        promotion: p.promotion,
        promoPrice: p.promoPrice,
        productUrl: p.productUrl,
        imageUrl: p.imageUrl,
        source: p.source,
        capturedAt: p.capturedAt.toISOString(),
      })),
    })
  } catch (e) {
    console.error('[supermarkets/slug]', e)
    return NextResponse.json({ error: 'Erro ao carregar supermercado' }, { status: 500 })
  }
}
