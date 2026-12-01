// GET/POST/DELETE /api/loyalty — Cartões de Fidelização (integração estruturada)
// FASE ATUAL: registo do cartão do utilizador por mercado (número + titular).
// NOVA FASE: sincronização automática de descontos/cupões de cada mercado
// (o status passará de 'registado' para 'sincronizado' quando a integração existir).
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loyaltyProgramForSlug, loyaltyUnavailableNote } from '@/lib/loyalty'
import type { LoyaltyMarketDTO } from '@/lib/types'

const SYNC_PENDING = true // passa a false quando a integração/sincronização for criada na nova fase

async function buildLoyaltyPage(householdId: string) {
  const [markets, accounts] = await Promise.all([
    db.supermarket.findMany({ orderBy: { name: 'asc' } }),
    db.loyaltyAccount.findMany({ where: { householdId } }),
  ])
  const byMarket = new Map(accounts.map((a) => [a.supermarketId, a]))
  const rows: LoyaltyMarketDTO[] = markets.map((m) => {
    const program = loyaltyProgramForSlug(m.slug)
    const acc = byMarket.get(m.id)
    return {
      marketId: m.id,
      name: m.name,
      slug: m.slug,
      color: m.color,
      program,
      account:
        acc != null
          ? {
              status: acc.status,
              holderName: acc.holderName,
              cardNumber: acc.cardNumber,
              syncedAt: acc.syncedAt ? acc.syncedAt.toISOString() : null,
              updatedAt: acc.updatedAt.toISOString(),
            }
          : null,
      integrationPhase: SYNC_PENDING ? 'futura' : 'atual',
    }
  })
  // Mercados com programa primeiro; sem programa no fim
  rows.sort((a, b) => {
    const pa = a.program ? 0 : 1
    const pb = b.program ? 0 : 1
    return pa - pb || a.name.localeCompare(b.name)
  })
  return { syncPending: SYNC_PENDING, markets: rows }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    return NextResponse.json(await buildLoyaltyPage(householdId))
  } catch (e) {
    console.error('[loyalty GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar fidelização' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      marketId?: string
      holderName?: string
      cardNumber?: string
    }
    if (!body.householdId || !body.marketId) {
      return NextResponse.json({ error: 'householdId e marketId obrigatórios' }, { status: 400 })
    }
    const market = await db.supermarket.findUnique({ where: { id: body.marketId } })
    if (!market) return NextResponse.json({ error: 'Mercado não encontrado' }, { status: 404 })
    const program = loyaltyProgramForSlug(market.slug)
    if (!program) {
      const note = loyaltyUnavailableNote(market.slug) ?? 'Este mercado não tem programa de fidelização.'
      return NextResponse.json({ error: note }, { status: 400 })
    }
    const cardNumber = (body.cardNumber ?? '').trim()
    const holderName = (body.holderName ?? '').trim()
    if (cardNumber.length < 4) {
      return NextResponse.json(
        { error: 'Indica o número do cartão (mínimo 4 dígitos).' },
        { status: 400 },
      )
    }
    await db.loyaltyAccount.upsert({
      where: {
        householdId_supermarketId: { householdId: body.householdId, supermarketId: market.id },
      },
      update: { program: program.program, holderName: holderName || null, cardNumber, status: 'registado', syncedAt: null },
      create: {
        householdId: body.householdId,
        supermarketId: market.id,
        program: program.program,
        holderName: holderName || null,
        cardNumber,
        status: 'registado',
      },
    })
    return NextResponse.json({
      page: await buildLoyaltyPage(body.householdId),
      message: `${program.program} registado. A sincronização de descontos é ativada numa nova fase.`,
    })
  } catch (e) {
    console.error('[loyalty POST]', e)
    return NextResponse.json({ error: 'Erro ao guardar cartão de fidelização' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    const marketId = searchParams.get('marketId')
    if (!householdId || !marketId) {
      return NextResponse.json({ error: 'householdId e marketId obrigatórios' }, { status: 400 })
    }
    await db.loyaltyAccount.deleteMany({ where: { householdId, supermarketId: marketId } })
    return NextResponse.json({ page: await buildLoyaltyPage(householdId) })
  } catch (e) {
    console.error('[loyalty DELETE]', e)
    return NextResponse.json({ error: 'Erro ao remover cartão' }, { status: 500 })
  }
}
