// GET /api/stats?householdId= — estatísticas e hábitos
import { NextResponse } from 'next/server'
import { computeStats } from '@/lib/mercatool'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const stats = await computeStats(householdId)
    return NextResponse.json(stats)
  } catch (e) {
    console.error('[stats]', e)
    return NextResponse.json({ error: 'Erro ao calcular estatísticas' }, { status: 500 })
  }
}
