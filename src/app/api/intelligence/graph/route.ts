// GET /api/intelligence/graph?householdId= — Household Knowledge Graph (FASE 3.0)
// Grafo Família → Produto → Categoria → Receita → Despesa → Mercado → Promoção
import { NextResponse } from 'next/server'
import { buildKnowledgeGraphDTO, refreshKnowledgeGraph } from '@/lib/intelligence-engine'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const graph = await buildKnowledgeGraphDTO(householdId)
    return NextResponse.json(graph)
  } catch (e) {
    console.error('[intelligence/graph]', e)
    return NextResponse.json({ error: 'Erro ao construir o grafo de conhecimento' }, { status: 500 })
  }
}

// POST → re-materializa as arestas a partir dos dados transacionais
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { householdId?: string }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const edgeCount = await refreshKnowledgeGraph(body.householdId)
    const graph = await buildKnowledgeGraphDTO(body.householdId)
    return NextResponse.json({ ok: true, edgeCount, graph })
  } catch (e) {
    console.error('[intelligence/graph POST]', e)
    return NextResponse.json({ error: 'Erro ao sincronizar o grafo de conhecimento' }, { status: 500 })
  }
}
