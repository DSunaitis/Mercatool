// GET /api/intelligence?householdId= — FASE 2.5: Consumer Intelligence Platform
import { NextResponse } from 'next/server'
import { computeIntelligence } from '@/lib/intelligence'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const data = await computeIntelligence(householdId)
    return NextResponse.json(data)
  } catch (e) {
    console.error('[intelligence]', e)
    return NextResponse.json({ error: 'Erro ao calcular inteligência de consumo' }, { status: 500 })
  }
}
