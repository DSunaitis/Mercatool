// POST /api/supermarkets/sync — sincroniza preços live dos 4 supermercados integrados
// Body opcional: { ingredients?: string[] (ids), supermarket?: 'continente' | 'pingodoce' | 'lidl' | 'auchan' }
// Sem body: sincroniza até 20 ingredientes com preços em todos os mercados alvo.
import { NextResponse } from 'next/server'
import { isSupermarketSlug } from '@/lib/supermarkets/types'
import { syncPrices } from '@/lib/supermarkets/sync'

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json().catch(() => ({}))
    const b = (body ?? {}) as { ingredients?: unknown; supermarket?: unknown }

    let ingredientIds: string[] | undefined
    if (Array.isArray(b.ingredients)) {
      ingredientIds = b.ingredients
        .filter((x): x is string => typeof x === 'string')
        .slice(0, 20)
    }

    let supermarketSlug: string | undefined
    if (typeof b.supermarket === 'string') {
      if (!isSupermarketSlug(b.supermarket)) {
        return NextResponse.json(
          { error: 'Supermercado não suportado. Integrações: continente, pingodoce, lidl, auchan' },
          { status: 400 },
        )
      }
      supermarketSlug = b.supermarket
    }

    const summary = await syncPrices({ ingredientIds, supermarketSlug })
    return NextResponse.json(summary)
  } catch (e) {
    console.error('[supermarkets/sync]', e)
    return NextResponse.json({ error: 'Erro ao sincronizar preços' }, { status: 500 })
  }
}
