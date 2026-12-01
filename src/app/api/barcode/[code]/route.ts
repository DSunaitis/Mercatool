// GET /api/barcode/[code] — leitura de código de barras EAN (Fase 2 BDD)
// Dado que o utilizador digitaliza um EAN13
// Quando o código existe na base EAN Portugal (ou no catálogo de produtos,
// ou na base internacional Open Food Facts)
// Então os dados do produto são preenchidos automaticamente
// Ordem de resolução: 1) EanProduct (base PT) → 2) Ingredient.barcode → 3) OFF
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

interface OffProduct {
  product_name?: string
  product_name_pt?: string
  brands?: string
  quantity?: string
  categories?: string
}

// Converte "1 L", "6 x 100 g", "500 ml" em { quantity, unit }
function parseQuantity(raw?: string): { quantity: number; unit: string } {
  if (!raw) return { quantity: 1, unit: 'un' }
  const t = raw.toLowerCase().replace(',', '.')
  const multiplier = t.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/)
  if (multiplier) {
    const per = parseFloat(multiplier[2])
    const mult = parseFloat(multiplier[1])
    if (Number.isFinite(per) && Number.isFinite(mult)) {
      const unitMatch = t.match(/\b(kg|g|l|ml|cl)\b/)
      return { quantity: per * mult, unit: unitMatch?.[1] === 'cl' ? 'ml' : unitMatch?.[1] ?? 'un' }
    }
  }
  const m = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|l|ml|cl|un)\b/)
  if (m) {
    const qty = parseFloat(m[1])
    if (Number.isFinite(qty) && qty > 0) {
      return { quantity: qty, unit: m[2] === 'cl' ? 'ml' : m[2] }
    }
  }
  return { quantity: 1, unit: 'un' }
}

async function lookupExternal(clean: string): Promise<OffProduct | null> {
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=product_name,product_name_pt,brands,quantity,categories`, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'MercaTool/1.0 (contacto@mercatool.pt)' },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { status?: number; product?: OffProduct }
    if (data.status !== 1 || !data.product) return null
    return data.product
  } catch {
    return null
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params
    const clean = (code ?? '').trim()
    if (!/^\d{8,14}$/.test(clean)) {
      return NextResponse.json(
        { error: 'Código de barras inválido. Introduz um EAN com 8 a 14 dígitos.', code: 'BARCODE_INVALIDO' },
        { status: 400 },
      )
    }

    // 1) Base EAN Portugal — catálogo curado de produtos PT
    const ean = await db.eanProduct.findUnique({ where: { ean: clean } })
    if (ean) {
      // Vínculo direto ao catálogo de produtos → devolve o produto pronto a guardar
      if (ean.ingredientId) {
        const ingredient = await db.ingredient.findFirst({
          where: { id: ean.ingredientId, deletedAt: null },
          include: { category: true },
        })
        if (ingredient) {
          return NextResponse.json({
            source: 'base',
            ingredient: {
              id: ingredient.id,
              name: ingredient.name,
              unit: ingredient.unit,
              barcode: clean,
              brand: ean.brand ?? ingredient.brand,
              location: ean.location,
              quantity: ean.quantity,
              category: ingredient.category
                ? { id: ingredient.category.id, name: ingredient.category.name, icon: ingredient.category.icon }
                : null,
            },
          })
        }
      }
      // Produto da base EAN sem vínculo ao catálogo → pré-preenche o registo
      // (o nome/marca/categoria sugeridos aceleram a confirmação do utilizador)
      const categoryRecord = ean.category
        ? await db.category.findFirst({ where: { name: ean.category } })
        : null
      return NextResponse.json({
        source: 'ean_pt',
        ingredient: {
          id: null,
          name: ean.name,
          unit: ['kg', 'g', 'l', 'ml', 'un', 'emb'].includes(ean.unit) ? ean.unit : 'un',
          quantity: ean.quantity,
          barcode: clean,
          brand: ean.brand,
          location: ean.location,
          category: categoryRecord
            ? { id: categoryRecord.id, name: categoryRecord.name, icon: categoryRecord.icon }
            : null,
        },
      })
    }

    // 2) Base de produtos interna (catálogo MercaTool)
    const ingredient = await db.ingredient.findFirst({
      where: { barcode: clean, deletedAt: null },
      include: { category: true },
    })
    if (ingredient) {
      return NextResponse.json({
        source: 'base',
        ingredient: {
          id: ingredient.id,
          name: ingredient.name,
          unit: ingredient.unit,
          barcode: ingredient.barcode,
          brand: ingredient.brand,
          location: null,
          category: ingredient.category
            ? { id: ingredient.category.id, name: ingredient.category.name, icon: ingredient.category.icon }
            : null,
        },
      })
    }

    // 3) Base externa (Open Food Facts) — nome, marca e quantidade
    const ext = await lookupExternal(clean)
    if (ext) {
      const name = (ext.product_name_pt || ext.product_name || '').trim()
      if (name.length > 1) {
        const parsed = parseQuantity(ext.quantity)
        return NextResponse.json({
          source: 'externa',
          ingredient: {
            id: null,
            name: name.slice(0, 80),
            unit: parsed.unit,
            quantity: parsed.quantity,
            barcode: clean,
            brand: ext.brands?.split(',')[0]?.trim() ?? null,
            location: null,
            category: null,
          },
        })
      }
    }

    return NextResponse.json(
      { error: 'Código não encontrado na base de produtos. Podes registá-lo manualmente.', code: 'BARCODE_NOT_FOUND' },
      { status: 404 },
    )
  } catch (e) {
    console.error('[barcode GET]', e)
    return NextResponse.json({ error: 'Erro na pesquisa do código de barras' }, { status: 500 })
  }
}
