// GET /api/dashboard?householdId= — widgets do dashboard
import { NextResponse } from 'next/server'
import { computeDashboard } from '@/lib/mercatool'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const data = await computeDashboard(householdId)
    return NextResponse.json(data)
  } catch (e) {
    console.error('[dashboard]', e)
    return NextResponse.json({ error: 'Erro ao carregar dashboard' }, { status: 500 })
  }
}
