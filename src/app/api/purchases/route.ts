// GET/POST /api/purchases — Histórico de Compras (secção 1: Captura Automática de Compras)
// POST: importa uma compra completa (talão OCR, importação eletrónica ou manual):
//   cria o Purchase com linhas (nome, marca, quantidade, preço unitário, promoção),
//   adiciona ao inventário e emite eventos purchase_registered.
// GET: devolve as últimas compras do agregado.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { recordDomainEvent, refreshFeatures, refreshKnowledgeGraph } from '@/lib/intelligence-engine'
import type { PurchaseImportItemDTO } from '@/lib/types'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const take = Math.min(Number(searchParams.get('limit') ?? 10) || 10, 50)

    const purchases = await db.purchase.findMany({
      where: { householdId },
      orderBy: { purchasedAt: 'desc' },
      take,
      include: { market: { select: { name: true } }, items: true },
    })

    return NextResponse.json({
      purchases: purchases.map((p) => ({
        id: p.id,
        storeName: p.storeName,
        marketName: p.market?.name ?? null,
        total: p.total,
        source: p.source,
        purchasedAt: p.purchasedAt.toISOString(),
        items: p.items.map((i) => ({
          ingredientId: i.ingredientId,
          name: i.name,
          brand: i.brand,
          quantity: i.quantity,
          unit: i.unit,
          unitPrice: i.unitPrice,
          lineTotal: i.lineTotal,
          promotion: i.promotion,
        })),
      })),
    })
  } catch (e) {
    console.error('[purchases GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar histórico de compras' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      storeName?: string | null
      marketId?: string | null
      source?: string
      purchasedAt?: string | null
      scanId?: string | null // fatura interpretada por imagem (ReceiptScan) a confirmar
      items?: PurchaseImportItemDTO[]
    }
    if (!body.householdId || !body.items || body.items.length === 0) {
      return NextResponse.json({ error: 'Dados incompletos: householdId e items são obrigatórios' }, { status: 400 })
    }

    const household = await db.household.findUnique({
      where: { id: body.householdId },
      select: { id: true, userId: true },
    })
    if (!household) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const validItems = body.items.filter((i) => i.name?.trim() && Number(i.quantity) > 0)
    if (validItems.length === 0) {
      return NextResponse.json({ error: 'Nenhum artigo válido na compra' }, { status: 400 })
    }

    // Ingredientes referenciados (para unidade/brand do catálogo)
    const ingredientIds = [...new Set(validItems.map((i) => i.ingredientId).filter((v): v is string => !!v))]
    const ingredients = ingredientIds.length > 0
      ? await db.ingredient.findMany({ where: { id: { in: ingredientIds } } })
      : []
    const ingById = new Map(ingredients.map((i) => [i.id, i]))

    let total = 0
    const lines: {
      ingredientId: string | null
      name: string
      brand: string | null
      quantity: number
      unit: string
      unitPrice: number | null
      lineTotal: number | null
      promotion: string | null
      ean: string | null
    }[] = []

    for (const item of validItems) {
      const qty = Number(item.quantity)
      const ing = item.ingredientId ? ingById.get(item.ingredientId) : null
      const unitPrice = typeof item.unitPrice === 'number' && item.unitPrice > 0 ? item.unitPrice : null
      const lineTotal = typeof item.lineTotal === 'number' && item.lineTotal > 0
        ? item.lineTotal
        : unitPrice != null ? Math.round(unitPrice * qty * 100) / 100 : null
      total += lineTotal ?? 0
      const ean = (item.ean ?? '').replace(/\D/g, '')
      lines.push({
        ingredientId: ing?.id ?? null,
        name: item.name.trim(),
        brand: item.brand?.trim() || ing?.brand || null,
        quantity: qty,
        unit: item.unit || ing?.unit || 'un',
        unitPrice,
        lineTotal,
        promotion: item.promotion?.trim() || null,
        ean: /^\d{8,14}$/.test(ean) ? ean : null,
      })
    }
    total = Math.round(total * 100) / 100

    // Pares EAN → produto para a aprendizagem da base (PurchaseItem não guarda EAN)
    const eanLinks = lines
      .filter((l) => l.ean && l.ingredientId)
      .map((l) => ({ ean: l.ean!, ingredientId: l.ingredientId!, name: l.name, brand: l.brand, unit: l.unit }))

    // 1) Histórico de compras (fonte da verdade do Preço Médio pago / Último Preço)
    // Quando a compra confirma uma fatura lida por imagem, adota a loja e a data
    // interpretadas pelo OCR (o utilizador não repetiu esses dados manualmente)
    let scan: { id: string; store: string | null; purchasedAt: Date | null } | null = null
    if (body.scanId) {
      const found = await db.receiptScan.findFirst({
        where: { id: body.scanId, householdId: body.householdId },
        select: { id: true, store: true, purchasedAt: true },
      })
      if (found) scan = found
    }

    const purchase = await db.purchase.create({
      data: {
        householdId: body.householdId,
        marketId: body.marketId || null,
        storeName: body.storeName?.trim() || scan?.store || null,
        source: body.source || (scan ? 'fatura' : 'importacao'),
        purchasedAt: body.purchasedAt ? new Date(body.purchasedAt) : (scan?.purchasedAt ?? new Date()),
        total,
        items: {
          create: lines.map(({ ean: _ean, ...rest }) => rest), // PurchaseItem não tem coluna EAN
        },
      },
    })

    // A fatura confirmada passa a 'importado' e fica vinculada à compra gerada
    if (scan) {
      try {
        await db.receiptScan.update({
          where: { id: scan.id },
          data: { status: 'importado', purchaseId: purchase.id },
        })
      } catch {
        // atualização do histórico de faturas não bloqueia a compra
      }
    }

    // 2) Inventário inteligente: nova compra atualiza o stock automaticamente
    let imported = 0
    for (const line of lines) {
      if (!line.ingredientId) continue
      const existing = await db.pantryItem.findFirst({
        where: { householdId: body.householdId, ingredientId: line.ingredientId },
      })
      if (existing) {
        await db.pantryItem.update({
          where: { id: existing.id },
          data: { quantity: Math.round((existing.quantity + line.quantity) * 1000) / 1000 },
        })
      } else {
        await db.pantryItem.create({
          data: {
            householdId: body.householdId,
            ingredientId: line.ingredientId,
            quantity: line.quantity,
            unit: line.unit,
            minQuantity: 0,
            location: 'Despensa',
          },
        })
      }
      imported++

      // Event Sourcing: cada artigo comprado é um evento de compra com preço
      await recordDomainEvent({
        householdId: body.householdId,
        userId: household.userId,
        type: 'purchase_registered',
        aggregateType: 'pantry_item',
        aggregateId: line.ingredientId,
        payload: {
          ingredient: line.name,
          brand: line.brand,
          quantity: line.quantity,
          unit: line.unit,
          unitPrice: line.unitPrice,
          lineTotal: line.lineTotal,
          store: body.storeName ?? null,
          source: body.source ?? 'importacao',
        },
      })
    }

    // 3) Ativo de dados: re-materializa grafo + features
    try {
      await refreshKnowledgeGraph(body.householdId)
      await refreshFeatures(body.householdId)
    } catch {
      // ativo de dados não bloqueia o fluxo de compra
    }

    // 4) ETAPA 7 do pipeline OCR — aprendizagem da Base EAN Portugal:
    //    o EAN lido na fatura fica vinculado ao produto confirmado pelo
    //    utilizador. Na próxima digitalização/fatura, a resolução é imediata.
    for (const link of eanLinks) {
      try {
        await db.eanProduct.upsert({
          where: { ean: link.ean },
          update: { ingredientId: link.ingredientId, verified: true },
          create: {
            ean: link.ean,
            name: link.name.slice(0, 120),
            brand: link.brand,
            unit: link.unit,
            quantity: 1,
            source: 'ocr',
            verified: true,
            ingredientId: link.ingredientId,
          },
        })
      } catch {
        // aprendizagem não bloqueia o fluxo de compra
      }
    }

    return NextResponse.json({ ok: true, purchaseId: purchase.id, imported, total })
  } catch (e) {
    console.error('[purchases POST]', e)
    return NextResponse.json({ error: 'Erro ao registar a compra' }, { status: 500 })
  }
}
