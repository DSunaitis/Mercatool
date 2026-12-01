// POST /api/ai/chat — Assistente IA Alimentar com contexto Home Intelligence
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { llm } from '@/lib/ai'
import { parseJsonArray } from '@/lib/mercatool'
import { getPortalSettings } from '@/lib/settings'
import { buildAssistantContext } from '@/lib/home-intelligence'
import type { ChatMessageDTO } from '@/lib/types'

export async function POST(req: Request) {
  try {
    // Gate do módulo de inteligência: Assistente IA pode ser desativado pelo admin
    if (!(await getPortalSettings()).aiAssistantEnabled) {
      return NextResponse.json(
        { error: 'O Assistente IA está temporariamente desativado pelo administrador.', code: 'AI_DISABLED' },
        { status: 403 },
      )
    }
    const body = (await req.json()) as {
      householdId?: string
      message?: string
      history?: ChatMessageDTO[]
      userPlan?: string
      userName?: string
    }
    const message = (body.message ?? '').trim()
    if (!body.householdId || !message) {
      return NextResponse.json({ error: 'Mensagem vazia' }, { status: 400 })
    }

    const household = await db.household.findUnique({
      where: { id: body.householdId },
      include: { user: true, residents: true },
    })
    if (!household) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const [pantry, habitLogs] = await Promise.all([
      db.pantryItem.findMany({ where: { householdId: body.householdId }, include: { ingredient: true } }),
      db.consumptionLog.findMany({
        where: { householdId: body.householdId, createdAt: { gte: new Date(Date.now() - 14 * 86400000) } },
      }),
    ])

    const pantryCtx =
      pantry.map((p) => `- ${p.ingredient.name}: ${p.quantity} ${p.unit}${p.expirationDate ? ` (validade: ${p.expirationDate.toLocaleDateString('pt-PT')})` : ''}`).join('\n') || 'Despensa vazia'

    const habitTotals = new Map<string, number>()
    for (const log of habitLogs) habitTotals.set(log.ingredientName, (habitTotals.get(log.ingredientName) ?? 0) + log.quantity)
    const habitsCtx = [...habitTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, q]) => `- ${name}: ~${Math.round((q / 2) * 10) / 10} por semana`)
      .join('\n')

    const residentsCtx = household.residents
      .map((r) => {
        const prefs = parseJsonArray(r.preferences).join(', ')
        const allergies = [...parseJsonArray(r.allergies), ...parseJsonArray(r.bannedFoods)].join(', ')
        const restrictions = parseJsonArray(r.restrictions).join(', ')
        return `- ${r.name} (${r.age ?? '?'} anos)${prefs ? ` | gosta de: ${prefs}` : ''}${allergies ? ` | não pode: ${allergies}` : ''}${restrictions ? ` | restrições: ${restrictions}` : ''}`
      })
      .join('\n')

    // Home Intelligence: validade preditiva, rutura, previsões financeiras e índices
    const homeIntel = await buildAssistantContext(body.householdId)

    const system = `És o Assistente MercaTool, Copilot doméstico de gestão alimentar em Portugal. Responde SEMPRE em português de Portugal, de forma concisa (máx. 150 palavras), prática e simpática. Usa listas curtas quando ajuda. Nunca sugiras ingredientes proibidos e respeita alergias. Quando te perguntarem o que cozinhar, baseia-te APENAS no stock real indicado. Podes responder a perguntas sobre validade, ruturas, previsões de gasto, desperdício e receitas usando os dados de INTELIGÊNCIA PREDITIVA (são cálculos reais do motor MercaTool — usa-os como verdade).

AGREGADO (${household.name}, ${household.residents.length} pessoas, objetivo: ${household.objective ?? 'equilíbrio'}):
${residentsCtx}

STOCK ATUAL:
${pantryCtx}

HÁBITOS APRENDIDOS (últimas 2 semanas):
${habitsCtx || 'Ainda a aprender'}

${homeIntel || ''}`

    const history = (body.history ?? [])
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }))

    const reply = await llm([{ role: 'assistant', content: system }, ...history, { role: 'user', content: message }])
    if (!reply) {
      return NextResponse.json({ error: 'A IA não respondeu. Tenta novamente.' }, { status: 502 })
    }

    await db.aiLog.create({
      data: { householdId: body.householdId, type: 'chat', detail: message.slice(0, 120) },
    })

    return NextResponse.json({ reply })
  } catch (e) {
    console.error('[ai/chat]', e)
    return NextResponse.json({ error: 'Erro no assistente IA' }, { status: 500 })
  }
}
