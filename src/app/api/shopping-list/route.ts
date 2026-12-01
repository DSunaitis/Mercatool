// GET/POST /api/shopping-list — lista de compras
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getActiveShoppingList, generateShoppingList } from '@/lib/mercatool'
import { recordDomainEvent } from '@/lib/intelligence-engine'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const list = await getActiveShoppingList(householdId)
    return NextResponse.json({ list })
  } catch (e) {
    console.error('[shopping-list GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar lista' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const list = await generateShoppingList(body.householdId)

    // Event Sourcing: lista gerada automaticamente (base do totalizador de preços)
    const hh = await db.household.findUnique({ where: { id: body.householdId }, select: { userId: true } })
    await recordDomainEvent({
      householdId: body.householdId,
      userId: hh?.userId ?? null,
      type: 'list_generated',
      aggregateType: 'shopping_list',
      aggregateId: list.id,
      payload: { itemCount: list.items.length, source: 'auto', weekNumber: list.weekNumber ?? null },
    })

    return NextResponse.json({ list })
  } catch (e) {
    console.error('[shopping-list POST]', e)
    return NextResponse.json({ error: 'Erro ao gerar lista automática' }, { status: 500 })
  }
}
