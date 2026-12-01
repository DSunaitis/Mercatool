// GET /api/intelligence/events?householdId=&type=&limit= — Event Sourcing parcial (FASE 3.0)
// Stream de eventos de domínio imutáveis + contagem agregada por tipo.
import { NextResponse } from 'next/server'
import { listDomainEvents } from '@/lib/intelligence-engine'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    const limit = Math.min(200, Number(searchParams.get('limit') ?? 60) || 60)
    const stream = await listDomainEvents(householdId, limit)
    return NextResponse.json(stream)
  } catch (e) {
    console.error('[intelligence/events]', e)
    return NextResponse.json({ error: 'Erro ao carregar o event stream' }, { status: 500 })
  }
}
