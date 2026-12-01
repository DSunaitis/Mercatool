// GET/POST /api/intelligence/scores?householdId= — os 4 Scores (FASE 3.0)
// Financial Health · Food Health · Sustainability · Resilience
// GET: cálculo em tempo real + histórico de snapshots.
// POST: persiste um novo snapshot no histórico (relatórios premium).
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { computeScores, saveScoreSnapshot } from '@/lib/intelligence-engine'
import type { ScoreHistoryPointDTO } from '@/lib/types'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const [scores, rawHistory] = await Promise.all([
      computeScores(householdId),
      db.scoreSnapshot.findMany({ where: { householdId }, orderBy: { computedAt: 'desc' }, take: 12 }),
    ])

    const history: ScoreHistoryPointDTO[] = rawHistory
      .map((s) => ({
        computedAt: s.computedAt.toISOString(),
        financial: s.financial,
        food: s.food,
        sustainability: s.sustainability,
        resilience: s.resilience,
        average: Math.round((s.financial + s.food + s.sustainability + s.resilience) / 4),
        band: s.band,
      }))
      .reverse()

    return NextResponse.json({ ...scores, history })
  } catch (e) {
    console.error('[intelligence/scores]', e)
    return NextResponse.json({ error: 'Erro ao calcular os scores' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const scores = await saveScoreSnapshot(body.householdId)
    return NextResponse.json({ ok: true, scores })
  } catch (e) {
    console.error('[intelligence/scores POST]', e)
    return NextResponse.json({ error: 'Erro ao gravar o snapshot de scores' }, { status: 500 })
  }
}
