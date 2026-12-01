// GET/POST/PATCH /api/weekly-list — FASE 2.3 Passo 5: Compras da Semana
// GET ?householdId= → lista da semana atual (cria/agrega automaticamente)
// POST { householdId, regenerate?: true } → regenera artigos (mantém verificados)
// PATCH { householdId, itemId, checked } | { householdId, marketId } → atualiza
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getOrCreateWeeklyList, regenerateWeeklyList, serializeWeeklyList } from '@/lib/weekly'
import { recordDomainEvent } from '@/lib/intelligence-engine'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const list = await getOrCreateWeeklyList(householdId)
    return NextResponse.json({ list: await serializeWeeklyList(list) })
  } catch (e) {
    console.error('[weekly-list GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar lista semanal' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string; regenerate?: boolean }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const list = body.regenerate
      ? await regenerateWeeklyList(body.householdId)
      : await getOrCreateWeeklyList(body.householdId)

    // Event Sourcing: lista semanal gerada/regenerada
    if (body.regenerate) {
      const hh = await db.household.findUnique({ where: { id: body.householdId }, select: { userId: true } })
      await recordDomainEvent({
        householdId: body.householdId,
        userId: hh?.userId ?? null,
        type: 'list_generated',
        aggregateType: 'shopping_list',
        aggregateId: list.id,
        payload: { itemCount: list.items.length, source: 'semanal', weekNumber: list.weekNumber ?? null },
      })
    }

    return NextResponse.json({ list: await serializeWeeklyList(list) })
  } catch (e) {
    console.error('[weekly-list POST]', e)
    return NextResponse.json({ error: 'Erro ao regenerar lista semanal' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      itemId?: string
      checked?: boolean
      marketId?: string | null
    }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const list = await getOrCreateWeeklyList(body.householdId)

    if (typeof body.checked === 'boolean' && body.itemId) {
      await db.shoppingItem.updateMany({
        where: { id: body.itemId, listId: list.id },
        data: { checked: body.checked },
      })
    }
    if (body.marketId !== undefined) {
      if (body.marketId === null) {
        await db.shoppingList.update({ where: { id: list.id }, data: { marketId: null } })
      } else {
        const market = await db.supermarket.findUnique({ where: { id: body.marketId } })
        if (!market) return NextResponse.json({ error: 'Mercado não encontrado' }, { status: 404 })
        await db.shoppingList.update({ where: { id: list.id }, data: { marketId: market.id } })
      }
    }

    const fresh = await db.shoppingList.findUniqueOrThrow({
      where: { id: list.id },
      include: { items: { include: { ingredient: { include: { category: true } } } } },
    })
    return NextResponse.json({ list: await serializeWeeklyList(fresh) })
  } catch (e) {
    console.error('[weekly-list PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar lista semanal' }, { status: 500 })
  }
}
