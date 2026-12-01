// POST /api/shopping-list/complete — concluir compra: adiciona artigos verificados ao stock
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getActiveShoppingList } from '@/lib/mercatool'
import { recordDomainEvent, refreshFeatures, refreshKnowledgeGraph } from '@/lib/intelligence-engine'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const list = await db.shoppingList.findFirst({
      where: { householdId: body.householdId, status: 'ativa' },
      include: { items: true },
    })
    if (!list) return NextResponse.json({ error: 'Sem lista ativa' }, { status: 404 })

    const checked = list.items.filter((i) => i.checked)
    if (checked.length === 0) {
      return NextResponse.json({ error: 'Marca pelo menos um artigo como comprado' }, { status: 400 })
    }

    const household = await db.household.findUnique({
      where: { id: body.householdId },
      select: { userId: true, name: true },
    })
    const ingredientNames = await db.ingredient.findMany({
      where: { id: { in: checked.map((i) => i.ingredientId) } },
      select: { id: true, name: true },
    })

    // Secção 1: a compra concluída cria um Purchase no histórico com os preços
    // unitários do mercado da lista (ou preço médio de mercado, se sem mercado).
    const priceRows = await db.price.findMany({
      where: { ingredientId: { in: checked.map((i) => i.ingredientId) } },
      include: { supermarket: { select: { id: true, name: true } } },
    })
    const effPrice = (p: { price: number; promoPrice: number | null }) =>
      p.promoPrice != null && p.promoPrice > 0 && p.promoPrice < p.price ? p.promoPrice : p.price
    const pricePerIng = new Map<string, number>()
    for (const row of priceRows) {
      const eff = effPrice(row)
      const cur = pricePerIng.get(row.ingredientId)
      const listMarketPrice =
        list.marketId && row.supermarketId === list.marketId ? eff : null
      if (!cur) {
        // inicializa com preço do mercado da lista (se existir) — média corrigida depois
        pricePerIng.set(row.ingredientId, eff)
      } else if (listMarketPrice != null) {
        pricePerIng.set(row.ingredientId, listMarketPrice)
      }
    }
    // média simples para ingredientes sem preço do mercado da lista
    const sumByIng = new Map<string, { sum: number; n: number }>()
    for (const row of priceRows) {
      const eff = effPrice(row)
      const cur = sumByIng.get(row.ingredientId) ?? { sum: 0, n: 0 }
      cur.sum += eff
      cur.n += 1
      sumByIng.set(row.ingredientId, cur)
    }
    for (const [ingId, s] of sumByIng) {
      if (list.marketId && priceRows.some((r) => r.ingredientId === ingId && r.supermarketId === list.marketId)) continue
      pricePerIng.set(ingId, Math.round((s.sum / s.n) * 100) / 100)
    }

    const purchaseLines: {
      ingredientId: string | null
      name: string
      quantity: number
      unit: string
      unitPrice: number | null
      lineTotal: number | null
    }[] = []
    let purchaseTotal = 0
    for (const item of checked) {
      const unitPrice = pricePerIng.get(item.ingredientId) ?? null
      const lineTotal = unitPrice != null ? Math.round(unitPrice * item.quantity * 100) / 100 : null
      if (lineTotal != null) purchaseTotal += lineTotal
      purchaseLines.push({
        ingredientId: item.ingredientId,
        name: ingredientNames.find((i) => i.id === item.ingredientId)?.name ?? item.ingredientId,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice,
        lineTotal,
      })
    }
    const listMarket = list.marketId
      ? priceRows.find((r) => r.supermarketId === list.marketId)?.supermarket.name ?? null
      : null
    await db.purchase.create({
      data: {
        householdId: body.householdId,
        marketId: list.marketId ?? null,
        storeName: listMarket,
        source: 'lista',
        total: Math.round(purchaseTotal * 100) / 100,
        items: { create: purchaseLines },
      },
    })

    let addedCount = 0
    for (const item of checked) {
      const pantryItem = await db.pantryItem.findFirst({
        where: { householdId: body.householdId, ingredientId: item.ingredientId },
      })
      if (pantryItem) {
        await db.pantryItem.update({
          where: { id: pantryItem.id },
          data: { quantity: Math.round((pantryItem.quantity + item.quantity) * 1000) / 1000 },
        })
      } else {
        await db.pantryItem.create({
          data: {
            householdId: body.householdId,
            ingredientId: item.ingredientId,
            quantity: item.quantity,
            unit: item.unit,
            minQuantity: 0,
            location: 'Despensa',
          },
        })
      }
      addedCount++

      // Event Sourcing: cada artigo comprado é um evento de compra
      await recordDomainEvent({
        householdId: body.householdId,
        userId: household?.userId ?? null,
        type: 'purchase_registered',
        aggregateType: 'pantry_item',
        aggregateId: item.ingredientId,
        payload: {
          ingredient: ingredientNames.find((i) => i.id === item.ingredientId)?.name ?? item.ingredientId,
          quantity: item.quantity,
          unit: item.unit,
          reason: item.reason,
        },
      })
    }

    await db.shoppingList.update({ where: { id: list.id }, data: { status: 'concluida' } })

    // Event Sourcing: conclusão da compra (agregado shopping_list)
    await recordDomainEvent({
      householdId: body.householdId,
      userId: household?.userId ?? null,
      type: 'shopping_completed',
      aggregateType: 'shopping_list',
      aggregateId: list.id,
      payload: {
        household: household?.name ?? '',
        itemsPurchased: addedCount,
        itemsTotal: list.items.length,
        weekNumber: list.weekNumber,
      },
    })

    // Ativo de dados: re-materializa o grafo e as features após a mudança de estado
    await refreshKnowledgeGraph(body.householdId)
    await refreshFeatures(body.householdId)

    return NextResponse.json({
      ok: true,
      addedCount,
      list: await getActiveShoppingList(body.householdId),
    })
  } catch (e) {
    console.error('[shopping-list/complete]', e)
    return NextResponse.json({ error: 'Erro ao concluir compra' }, { status: 500 })
  }
}
