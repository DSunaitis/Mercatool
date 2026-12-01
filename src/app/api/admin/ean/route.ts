// GET/POST /api/admin/ean — gestão da Base EAN Portugal (painel admin)
// GET: pesquisa/listagem dos códigos EAN registados (com vínculos ao catálogo)
// POST: adiciona ou atualiza um produto da base (alimentação manual curada)
// A base alimenta a digitalização de códigos de barras e o matching de faturas.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, trackAdminAccess } from '@/lib/admin-guard'

export async function GET(req: Request) {
  const admin = await requireAdmin(req)
  if (!admin.ok) return admin.response

  try {
    const { searchParams } = new URL(req.url)
    const q = (searchParams.get('q') ?? '').trim()
    const limit = Math.min(Number(searchParams.get('limit') ?? 100) || 100, 200)

    const where = q
      ? {
          OR: [
            { name: { contains: q } },
            { brand: { contains: q } },
            { ean: { contains: q } },
          ],
        }
      : {}

    const [items, total] = await Promise.all([
      db.eanProduct.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      db.eanProduct.count({ where }),
    ])

    return NextResponse.json({
      items: items.map((p) => ({
        id: p.id,
        ean: p.ean,
        name: p.name,
        brand: p.brand,
        category: p.category,
        unit: p.unit,
        quantity: p.quantity,
        location: p.location,
        source: p.source,
        verified: p.verified,
        ingredientId: p.ingredientId,
        createdAt: p.createdAt.toISOString(),
      })),
      total,
    })
  } catch (e) {
    console.error('[admin/ean GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar base EAN' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const admin = await requireAdmin(req)
  if (!admin.ok) return admin.response

  try {
    const body = (await req.json()) as {
      ean?: string
      name?: string
      brand?: string | null
      category?: string | null
      unit?: string
      quantity?: number
      location?: string | null
      verified?: boolean
    }
    const ean = (body.ean ?? '').trim()
    const name = (body.name ?? '').trim()
    if (!/^\d{8,14}$/.test(ean)) {
      return NextResponse.json({ error: 'EAN inválido: 8 a 14 dígitos numéricos.' }, { status: 400 })
    }
    if (name.length < 2) {
      return NextResponse.json({ error: 'O nome do produto é obrigatório.' }, { status: 400 })
    }
    if (body.quantity != null && (!Number.isFinite(body.quantity) || body.quantity <= 0)) {
      return NextResponse.json({ error: 'Quantidade inválida.' }, { status: 400 })
    }

    const data = {
      name,
      brand: body.brand?.trim() || null,
      category: body.category?.trim() || null,
      unit: body.unit?.trim() || 'un',
      quantity: typeof body.quantity === 'number' && body.quantity > 0 ? body.quantity : 1,
      location: body.location?.trim() || null,
      source: 'admin',
      verified: body.verified ?? true,
    }

    // Vínculo automático ao catálogo de ingredientes (por nome exato)
    const ingredient = await db.ingredient.findFirst({ where: { name, deletedAt: null } })

    const saved = await db.eanProduct.upsert({
      where: { ean },
      update: { ...data, ingredientId: ingredient?.id ?? null },
      create: { ean, ...data, ingredientId: ingredient?.id ?? null },
    })

    trackAdminAccess(admin.userId, 'ean_base_update')

    return NextResponse.json({
      item: { ...saved, createdAt: saved.createdAt.toISOString() },
    })
  } catch (e) {
    console.error('[admin/ean POST]', e)
    return NextResponse.json({ error: 'Erro ao guardar produto na base EAN' }, { status: 500 })
  }
}
