// GET/POST /api/intelligence/features?householdId= — Feature Store (FASE 3.0)
// GET: lista as features materializadas (household, ingredientes, mercados).
// POST: recalcula e materializa todas as features (upsert idempotente).
import { NextResponse } from 'next/server'
import { listFeatures, refreshFeatures } from '@/lib/intelligence-engine'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const store = await listFeatures(householdId)
    return NextResponse.json(store)
  } catch (e) {
    console.error('[intelligence/features]', e)
    return NextResponse.json({ error: 'Erro ao carregar a feature store' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const count = await refreshFeatures(body.householdId)
    const store = await listFeatures(body.householdId)
    return NextResponse.json({ ok: true, computed: count, store })
  } catch (e) {
    console.error('[intelligence/features POST]', e)
    return NextResponse.json({ error: 'Erro ao recalcular a feature store' }, { status: 500 })
  }
}
