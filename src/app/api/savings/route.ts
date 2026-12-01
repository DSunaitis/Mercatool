// GET /api/savings — FASE 2.3: Dashboard "A Minha Poupança"
// Métricas históricas de poupança por agregado (mês atual + últimos meses).
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import type { SavingsDTO, SavingsMonthDTO } from '@/lib/types'

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const records = await db.savingsRecord.findMany({
      where: { householdId },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: { bestMarket: { select: { name: true } } },
      take: 12,
    })

    const history: SavingsMonthDTO[] = records
      .map((r) => ({
        year: r.year,
        month: r.month,
        label: MONTH_LABELS[r.month - 1] ?? `M${r.month}`,
        totalSpent: r.totalSpent,
        totalSaved: r.totalSaved,
        bestMarket: r.bestMarket?.name ?? null,
        maxDiffProduct: r.maxDiffProduct,
        maxDiffValue: r.maxDiffValue,
        avgEconomyPct: r.avgEconomyPct,
      }))
      .sort((a, b) => a.year - b.year || a.month - b.month)

    const now = new Date()
    const current = history.find((h) => h.year === now.getFullYear() && h.month === now.getMonth() + 1) ?? null
    const savedYearTotal = Math.round(history.reduce((a, h) => a + h.totalSaved, 0) * 100) / 100
    const avgEconomy =
      history.length > 0
        ? Math.round((history.reduce((a, h) => a + h.avgEconomyPct, 0) / history.length) * 10) / 10
        : 0

    const payload: SavingsDTO = {
      current,
      history: history.slice(-6),
      savedYearTotal,
      avgEconomy,
      bestMarketOfMonth: current?.bestMarket ?? null,
    }
    return NextResponse.json(payload)
  } catch (e) {
    console.error('[savings]', e)
    return NextResponse.json({ error: 'Erro ao carregar poupança' }, { status: 500 })
  }
}
