// POST /api/ai/insight — FASE 2.3: sugestões de IA (Inteligência Artificial)
// Recebe os factos calculados pelo motor de otimização/comparação e devolve
// uma sugestão curta em português de Portugal. Fallback: sugestão determinística.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { llm } from '@/lib/ai'
import { getPortalSettings } from '@/lib/settings'
import type { AiInsightDTO } from '@/lib/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      kind?: 'otima' | 'comparacao'
      data?: {
        suggestion?: string
        totalCost?: number
        savingsVsSingleBest?: number
        savingsVsPreferred?: number
        singleBestMarket?: string | null
        marketsUsed?: string[]
        preferredMarket?: string | null
        mode?: string
        topMarket?: string | null
        biggestSpreadProduct?: string | null
        biggestSpreadValue?: number | null
        itemCount?: number
      }
    }
    if (!body.householdId || !body.data) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const fallback = body.data.suggestion || 'Continue a comparar mercados para poupar na despesa semanal.'

    // Gate de inteligência: insights IA desativados pelo admin → fallback local
    if (!(await getPortalSettings()).aiInsightsEnabled) {
      return NextResponse.json({ text: fallback, source: 'local' } satisfies AiInsightDTO)
    }

    const hh = await db.household.findUnique({ where: { id: body.householdId }, include: { user: true } })
    if (!hh) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const context = `CONTEXT FACTS (JSON):
${JSON.stringify(
  {
    tipo: body.kind === 'otima' ? 'compra otima multi-mercado' : 'comparacao de mercados',
    modo: body.data.mode ?? null,
    custo_total_eur: body.data.totalCost ?? null,
    poupanca_vs_mercado_unico_eur: body.data.savingsVsSingleBest ?? null,
    poupanca_vs_mercado_preferido_eur: body.data.savingsVsPreferred ?? null,
    mercado_preferido: body.data.preferredMarket ?? null,
    melhor_mercado_unico: body.data.singleBestMarket ?? null,
    mercados_usados: body.data.marketsUsed ?? [],
    mercado_mais_economico: body.data.topMarket ?? null,
    produto_maior_diferenca: body.data.biggestSpreadProduct ?? null,
    maior_diferenca_eur: body.data.biggestSpreadValue ?? null,
    artigos: body.data.itemCount ?? null,
  },
  null,
  1,
)}`

    const reply = await llm([
      {
        role: 'assistant',
        content:
          'És o analista de poupança do MercaTool AI para utilizadores em Portugal. Com base APENAS nos factos fornecidos, escreve UMA sugestão curta (máx. 45 palavras), em português de Portugal, sem markdown e sem títulos. Usa os valores exatos em euros (formato 12,34€). Se a poupança por dividir a compra for relevante, destaca-a; caso contrário, confirma que está ao melhor preço. Nunca inventes dados novos.',
      },
      { role: 'user', content: context },
    ])

    if (reply) {
      const text = reply.trim().replace(/^["']|["']$/g, '')
      return NextResponse.json({ text, source: 'ia' } satisfies AiInsightDTO)
    }
    return NextResponse.json({ text: fallback, source: 'local' } satisfies AiInsightDTO)
  } catch (e) {
    console.error('[ai/insight]', e)
    return NextResponse.json(
      { text: 'Continue a comparar mercados para poupar na despesa semanal.', source: 'local' } satisfies AiInsightDTO,
    )
  }
}
