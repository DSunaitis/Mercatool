// ============================================================================
// /api/ocr/receipt — Leitura e Interpretação de Faturas por Imagem
// Orquestrador do pipeline definido em src/lib/receipt-ocr.ts:
//   POST   → etapas 1-6: valida imagem, interpreta (VLM), normaliza, resolve
//            contra Base EAN PT + catálogo, audita consistência, alimenta a
//            base EAN com EANs novos lidos na fatura e persiste ReceiptScan
//   GET    → histórico das faturas submetidas pelo agregado
//   DELETE → marca uma fatura como 'descartado' (soft, mantém auditoria)
// A confirmação do utilizador gera a Purchase (etapa 7: aprendizagem) em
// /api/purchases.
// ============================================================================
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  validateImage,
  processReceiptImage,
  type MatchingIngredient,
  type MatchingEanProduct,
} from '@/lib/receipt-ocr'

const HISTORY_LIMIT = 12

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string; image?: string }

    // ETAPA 1 — validação da imagem
    const image = validateImage(body.image ?? '')
    if (!image.ok) {
      return NextResponse.json({ error: image.error }, { status: 400 })
    }
    if (!body.householdId) {
      return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    }
    const household = await db.household.findUnique({
      where: { id: body.householdId },
      select: { id: true },
    })
    if (!household) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    // Bases de produtos para o matching (etapa 4)
    const [ingredients, eanProducts] = await Promise.all([
      db.ingredient.findMany({
        where: { deletedAt: null },
        include: { category: true },
        orderBy: { name: 'asc' },
      }),
      db.eanProduct.findMany({ orderBy: { updatedAt: 'desc' }, take: 3000 }),
    ])

    const matchingIngredients: MatchingIngredient[] = ingredients.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      barcode: i.barcode,
      category: i.category
        ? { id: i.category.id, name: i.category.name, icon: i.category.icon }
        : null,
    }))
    const matchingEans: MatchingEanProduct[] = eanProducts.map((p) => ({
      ean: p.ean,
      name: p.name,
      brand: p.brand,
      unit: p.unit,
      quantity: p.quantity,
      ingredientId: p.ingredientId,
      verified: p.verified,
    }))

    // ETAPAS 2-5 — interpretação, normalização, matching e auditoria
    const result = await processReceiptImage(body.image, matchingIngredients, matchingEans)
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }
    const { receipt } = result

    // ETAPA 7 (parcial) — aprendizagem da Base EAN a partir da fatura:
    // a) EAN válido lido e ainda inexistente → entra na base (source 'ocr', não verificado)
    // b) EAN já na base sem vínculo, mas linha resolvida para o catálogo → cria o vínculo
    for (const line of receipt.lines) {
      if (!line.ean) continue
      try {
        const existing = matchingEans.find((p) => p.ean === line.ean)
        if (!existing) {
          await db.eanProduct.create({
            data: {
              ean: line.ean,
              name: line.rawName.slice(0, 120),
              unit: line.unit,
              quantity: line.quantity,
              source: 'ocr',
              verified: false,
              ingredientId: line.ingredientId,
            },
          })
        } else if (!existing.ingredientId && line.ingredientId) {
          await db.eanProduct.update({
            where: { ean: line.ean },
            data: { ingredientId: line.ingredientId },
          })
        }
      } catch {
        // aprendizagem não bloqueia o fluxo de leitura
      }
    }

    // ETAPA 6 — persistência da interpretação (histórico de faturas)
    let scanId: string | null = null
    try {
      const scan = await db.receiptScan.create({
        data: {
          householdId: body.householdId,
          store: receipt.store,
          purchasedAt: receipt.purchasedAt,
          total: receipt.total,
          status: 'detetado',
          itemsJson: JSON.stringify(receipt.lines),
        },
      })
      scanId = scan.id
    } catch (e) {
      console.error('[ocr/receipt] persist scan', e)
    }

    // Analytics (não bloqueia o fluxo)
    try {
      await db.aiLog.create({
        data: {
          householdId: body.householdId,
          type: 'ocr_fatura',
          detail: `${receipt.lines.length} linhas interpretadas${receipt.store ? ` · ${receipt.store}` : ''}`,
        },
      })
    } catch {
      // analytics não bloqueia o fluxo
    }

    return NextResponse.json({
      scanId,
      store: receipt.store,
      date: receipt.purchasedAt ? receipt.purchasedAt.toISOString() : null,
      total: receipt.total,
      items: receipt.lines,
      audit: receipt.audit,
    })
  } catch (e) {
    console.error('[ocr/receipt]', e)
    return NextResponse.json({ error: 'Erro ao processar a fatura' }, { status: 500 })
  }
}

// GET — histórico das faturas submetidas pelo agregado (mais recentes primeiro)
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const scans = await db.receiptScan.findMany({
      where: { householdId, status: { not: 'descartado' } },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
    })

    return NextResponse.json({
      scans: scans.map((s) => {
        let itemsCount = 0
        try {
          itemsCount = (JSON.parse(s.itemsJson) as unknown[]).length
        } catch {
          itemsCount = 0
        }
        return {
          id: s.id,
          store: s.store,
          purchasedAt: s.purchasedAt ? s.purchasedAt.toISOString() : null,
          total: s.total,
          status: s.status,
          itemsCount,
          createdAt: s.createdAt.toISOString(),
          purchaseId: s.purchaseId,
        }
      }),
    })
  } catch (e) {
    console.error('[ocr/receipt GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar histórico de faturas' }, { status: 500 })
  }
}

// DELETE — marca uma fatura do histórico como 'descartado' (soft delete auditável)
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const scanId = searchParams.get('scanId')
    const householdId = searchParams.get('householdId')
    if (!scanId || !householdId) {
      return NextResponse.json({ error: 'scanId e householdId obrigatórios' }, { status: 400 })
    }

    const scan = await db.receiptScan.findFirst({ where: { id: scanId, householdId } })
    if (!scan) return NextResponse.json({ error: 'Fatura não encontrada' }, { status: 404 })

    await db.receiptScan.update({ where: { id: scan.id }, data: { status: 'descartado' } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[ocr/receipt DELETE]', e)
    return NextResponse.json({ error: 'Erro ao descartar a fatura' }, { status: 500 })
  }
}
