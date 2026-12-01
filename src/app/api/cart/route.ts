// POST /api/cart — FASE 2.3: Integração com Carrinho do Mercado
// Se existir API do mercado E o utilizador estiver ligado → cria carrinho automático (simulado).
// Caso contrário → gera lista estruturada para adição manual no site do mercado.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import type { CartItemPayload, CartResultDTO } from '@/lib/types'

function formatQty(qty: number): string {
  if (Number.isInteger(qty)) return String(qty)
  return qty.toLocaleString('pt-PT', { maximumFractionDigits: 2 })
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      marketId?: string
      items?: CartItemPayload[]
      estimatedTotal?: number
    }
    if (!body.householdId || !body.marketId) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const market = await db.supermarket.findUnique({ where: { id: body.marketId } })
    if (!market) return NextResponse.json({ error: 'Mercado não encontrado' }, { status: 404 })

    const items = (body.items ?? []).filter((i) => i.name)
    if (items.length === 0) {
      return NextResponse.json({ error: 'A lista está vazia.' }, { status: 400 })
    }

    const listText = items
      .map((i) => `- ${i.name} × ${formatQty(i.quantity)} ${i.unit}`)
      .join('\n')
    const estimatedTotal =
      body.estimatedTotal != null
        ? Math.round(body.estimatedTotal * 100) / 100
        : Math.round(items.reduce((a, i) => a + (Number(i.quantity) || 0), 0) * 100) / 100

    const connection = await db.marketConnection.findUnique({
      where: { householdId_supermarketId: { householdId: body.householdId, supermarketId: market.id } },
    })
    const connected = connection?.status === 'ligado'

    // API de carrinho disponível + utilizador ligado → criação automática (simulada)
    if (connected && market.hasApi) {
      const cartRef = `MRC-${Date.now().toString(36).toUpperCase()}`
      return NextResponse.json({
        mode: 'api',
        marketId: market.id,
        marketName: market.name,
        website: market.website,
        cartUrl: market.website ? `${market.website}/carrinho?ref=${cartRef}` : null,
        cartRef,
        listText,
        itemCount: items.length,
        estimatedTotal,
      } satisfies CartResultDTO)
    }

    // Sem API / sem ligação → lista estruturada para adição manual
    return NextResponse.json({
      mode: 'manual',
      marketId: market.id,
      marketName: market.name,
      website: market.website,
      cartUrl: null,
      cartRef: null,
      listText,
      itemCount: items.length,
      estimatedTotal,
    } satisfies CartResultDTO)
  } catch (e) {
    console.error('[cart]', e)
    return NextResponse.json({ error: 'Erro ao criar carrinho' }, { status: 500 })
  }
}
