// GET /api/prices — comparador de preços (aberto a todos os utilizadores)
// ?householdId= → lista de ingredientes com preços
// ?householdId=&ingredientId= → comparação de um produto
// ?householdId=&basket=1 → comparação do cesto
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    const ingredientId = searchParams.get('ingredientId')
    const basket = searchParams.get('basket') === '1'

    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    // Lista de ingredientes com preços
    if (!ingredientId && !basket) {
      const ingredients = await db.ingredient.findMany({
        where: { prices: { some: {} } },
        include: { category: true },
        orderBy: { name: 'asc' },
      })
      return NextResponse.json({
        ingredients: ingredients.map((i) => ({
          id: i.id,
          name: i.name,
          unit: i.unit,
          barcode: i.barcode,
          category: i.category ? { id: i.category.id, name: i.category.name, icon: i.category.icon } : null,
        })),
      })
    }

    // Comparação do cesto semanal
    if (basket) {
      const list = await db.shoppingList.findFirst({
        where: { householdId, status: 'ativa' },
        include: { items: { include: { ingredient: { include: { prices: { include: { supermarket: true } } } } } } },
      })
      if (!list || list.items.length === 0) {
        return NextResponse.json({ basket: [] })
      }
      const totals = new Map<string, { total: number; missing: number }>()
      const supermarkets = await db.supermarket.findMany({ orderBy: { name: 'asc' } })
      for (const sup of supermarkets) totals.set(sup.name, { total: 0, missing: 0 })
      for (const item of list.items) {
        const priceByMarket = new Map(item.ingredient.prices.map((p) => [p.supermarket.name, p.price]))
        for (const sup of supermarkets) {
          const t = totals.get(sup.name)!
          const price = priceByMarket.get(sup.name)
          if (price !== undefined) t.total += price * item.quantity
          else t.missing += 1
        }
      }
      const rows = supermarkets
        .map((s) => {
          const t = totals.get(s.name)!
          return {
            supermarket: s.name,
            total: Math.round(t.total * 100) / 100,
            missing: t.missing,
          }
        })
        .sort((a, b) => a.total - b.total)
      return NextResponse.json({ basket: rows })
    }

    // Comparação de um produto
    if (!ingredientId) return NextResponse.json({ error: 'ingredientId obrigatório' }, { status: 400 })
    const ingredient = await db.ingredient.findUnique({
      where: { id: ingredientId },
      include: { prices: { include: { supermarket: true } } },
    })
    if (!ingredient) return NextResponse.json({ error: 'Ingrediente não encontrado' }, { status: 404 })

    const eff = (p: { price: number; promoPrice?: number | null }) =>
      p.promoPrice !== null && p.promoPrice !== undefined && p.promoPrice < p.price ? p.promoPrice : p.price

    let quotes = ingredient.prices
      .map((p) => ({
        supermarketId: p.supermarketId,
        supermarket: p.supermarket.name,
        price: p.price,
        productName: p.productName,
        promotion: p.promotion,
        promoPrice: p.promoPrice,
        unit: p.unit,
        unitPrice: p.unitPrice,
        source: p.source,
        capturedAt: p.capturedAt.toISOString(),
      }))
      .sort((a, b) => eff(a) - eff(b))

    if (quotes.length === 0) {
      return NextResponse.json({ error: 'Sem preços para este produto' }, { status: 404 })
    }

    const best = quotes[0]
    const worst = quotes[quotes.length - 1]
    return NextResponse.json({
      ingredient: { id: ingredient.id, name: ingredient.name, unit: ingredient.unit },
      quotes,
      best,
      worst,
      saving: Math.round((eff(worst) - eff(best)) * 100) / 100,
    })
  } catch (e) {
    console.error('[prices]', e)
    return NextResponse.json({ error: 'Erro ao carregar preços' }, { status: 500 })
  }
}
