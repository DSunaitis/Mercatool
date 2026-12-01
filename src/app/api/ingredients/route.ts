// GET/POST /api/ingredients — pesquisa (autocomplete) e criação de ingredientes
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const q = (searchParams.get('q') ?? '').trim()
    const ingredients = await db.ingredient.findMany({
      where: q ? { name: { contains: q } } : {},
      include: { category: true },
      orderBy: { name: 'asc' },
      take: 25,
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
  } catch (e) {
    console.error('[ingredients]', e)
    return NextResponse.json({ error: 'Erro ao pesquisar ingredientes' }, { status: 500 })
  }
}

// POST — registar produto novo (ex.: produto digitalizado por código de barras
// que ainda não existe na base de produtos). Quando o registo traz um EAN,
// a base EAN Portugal é alimentada (source 'user') para futuras digitalizações.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string
      unit?: string
      categoryId?: string | null
      barcode?: string | null
      brand?: string | null
      quantity?: number | null
      location?: string | null
    }
    const name = (body.name ?? '').trim()
    if (name.length < 2) {
      return NextResponse.json({ error: 'O nome do produto é obrigatório.' }, { status: 400 })
    }
    const barcode = (body.barcode ?? '').trim() || null
    if (barcode && !/^\d{8,14}$/.test(barcode)) {
      return NextResponse.json({ error: 'Código de barras inválido (8 a 14 dígitos).' }, { status: 400 })
    }

    const existing = await db.ingredient.findFirst({ where: { name }, include: { category: true } })
    if (existing) {
      // Reutiliza o ingrediente existente e associa o código se estiver livre
      if (barcode && !existing.barcode) {
        const updated = await db.ingredient.update({
          where: { id: existing.id },
          data: { barcode },
          include: { category: true },
        })
        return NextResponse.json({
          ingredient: {
            id: updated.id,
            name: updated.name,
            unit: updated.unit,
            barcode: updated.barcode,
            category: updated.category
              ? { id: updated.category.id, name: updated.category.name, icon: updated.category.icon }
              : null,
          },
          created: false,
        })
      }
      return NextResponse.json({
        ingredient: {
          id: existing.id,
          name: existing.name,
          unit: existing.unit,
          barcode: existing.barcode,
          category: existing.category
            ? { id: existing.category.id, name: existing.category.name, icon: existing.category.icon }
            : null,
        },
        created: false,
      })
    }

    const created = await db.ingredient.create({
      data: {
        name,
        unit: body.unit ?? 'un',
        categoryId: body.categoryId ?? null,
        barcode,
        brand: (body.brand ?? '').trim() || null,
      },
      include: { category: true },
    })

    // Alimenta a base EAN Portugal: produtos registados por utilizadores
    // ficam disponíveis para todas as futuras digitalizações da plataforma
    if (barcode) {
      try {
        await db.eanProduct.upsert({
          where: { ean: barcode },
          update: {
            name,
            brand: (body.brand ?? '').trim() || null,
            unit: body.unit ?? 'un',
            quantity: typeof body.quantity === 'number' && body.quantity > 0 ? body.quantity : 1,
            location: body.location?.trim() || null,
            ingredientId: created.id,
          },
          create: {
            ean: barcode,
            name,
            brand: (body.brand ?? '').trim() || null,
            unit: body.unit ?? 'un',
            quantity: typeof body.quantity === 'number' && body.quantity > 0 ? body.quantity : 1,
            location: body.location?.trim() || null,
            source: 'user',
            ingredientId: created.id,
          },
        })
      } catch {
        // alimentação da base EAN não bloqueia o registo do produto
      }
    }

    return NextResponse.json({
      ingredient: {
        id: created.id,
        name: created.name,
        unit: created.unit,
        barcode: created.barcode,
        category: created.category
          ? { id: created.category.id, name: created.category.name, icon: created.category.icon }
          : null,
      },
      created: true,
    })
  } catch (e) {
    console.error('[ingredients POST]', e)
    return NextResponse.json({ error: 'Erro ao registar produto' }, { status: 500 })
  }
}
