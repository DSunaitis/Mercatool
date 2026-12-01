// GET/POST /api/connections — FASE 2.3: Mercados Conectados (login simulado)
// GET ?householdId= → todos os mercados com estado de ligação
// POST { householdId, marketId, action: 'ligar' | 'desligar', email?, password? }
// Nota: a palavra-passe não é persistida (simulação segura de ligação).
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadMarketMetas, serializeMarketMeta } from '@/lib/markets'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const { markets } = await loadMarketMetas(householdId)
    // Ordena: ligados primeiro, depois por nome
    markets.sort((a, b) => {
      const ca = a.connectionStatus === 'ligado' ? 0 : 1
      const cb = b.connectionStatus === 'ligado' ? 0 : 1
      return ca - cb || a.name.localeCompare(b.name)
    })
    return NextResponse.json({ markets })
  } catch (e) {
    console.error('[connections GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar mercados' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      marketId?: string
      action?: 'ligar' | 'desligar'
      email?: string
      password?: string
    }
    if (!body.householdId || !body.marketId || !body.action) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const market = await db.supermarket.findUnique({ where: { id: body.marketId } })
    if (!market) return NextResponse.json({ error: 'Mercado não encontrado' }, { status: 404 })

    if (body.action === 'ligar') {
      if (market.integrationPending || !market.hasApi) {
        return NextResponse.json(
          { error: `A integração de carrinho com ${market.name} ainda não está disponível.` },
          { status: 400 },
        )
      }
      const email = (body.email ?? '').trim()
      const password = (body.password ?? '').trim()
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return NextResponse.json({ error: 'Indique um email válido do mercado.' }, { status: 400 })
      }
      if (password.length < 4) {
        return NextResponse.json({ error: 'Palavra-passe demasiado curta.' }, { status: 400 })
      }
      const conn = await db.marketConnection.upsert({
        where: { householdId_supermarketId: { householdId: body.householdId, supermarketId: market.id } },
        update: { email, status: 'ligado', connectedAt: new Date() },
        create: { householdId: body.householdId, supermarketId: market.id, email, status: 'ligado', connectedAt: new Date() },
      })
      return NextResponse.json({
        market: serializeMarketMeta(market, conn),
        message: `${market.name} ligado com sucesso.`,
      })
    }

    const conn = await db.marketConnection.upsert({
      where: { householdId_supermarketId: { householdId: body.householdId, supermarketId: market.id } },
      update: { email: null, status: 'desligado', connectedAt: null },
      create: { householdId: body.householdId, supermarketId: market.id, status: 'desligado' },
    })
    return NextResponse.json({
      market: serializeMarketMeta(market, conn),
      message: `${market.name} desligado.`,
    })
  } catch (e) {
    console.error('[connections POST]', e)
    return NextResponse.json({ error: 'Erro na ligação ao mercado' }, { status: 500 })
  }
}
