// POST /api/ocr/product — reconhecimento de produto por fotografia (Fase 2)
// Foto do produto → IA identifica o alimento → preenche o formulário
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { vision, extractJson, normalizeText } from '@/lib/ai'

interface ParsedProduct {
  nome?: string
  name?: string
  unidade?: string
  unit?: string
  categoria?: string
  category?: string
}

interface IngredientRow {
  id: string
  name: string
  unit: string
  categoryId: string | null
  category: { id: string; name: string; icon: string } | null
}

function similarity(a: string, b: string): number {
  const na = normalizeText(a)
  const nb = normalizeText(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  if (na.includes(nb) || nb.includes(na)) return 0.85
  const ta = new Set(na.split(/\s+/).filter((w) => w.length > 2))
  const tb = new Set(nb.split(/\s+/).filter((w) => w.length > 2))
  if (ta.size === 0 || tb.size === 0) return 0
  let inter = 0
  for (const w of ta) if (tb.has(w)) inter++
  return inter / Math.max(ta.size, tb.size)
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { image?: string; householdId?: string }
    if (!body.image || !body.image.startsWith('data:image/')) {
      return NextResponse.json({ error: 'Envia uma fotografia válida do produto.' }, { status: 400 })
    }
    if (body.image.length > 8_000_000) {
      return NextResponse.json({ error: 'Imagem demasiado grande. Tenta uma foto mais leve.' }, { status: 413 })
    }

    const categories = await db.category.findMany({ orderBy: { name: 'asc' } })

    const prompt = `És um assistente que identifica alimentos e produtos de supermercado a partir de fotografias.
Analisa a imagem e devolve APENAS um objeto JSON válido, sem texto fora do JSON:
{ "nome": "nome simples do alimento em português de Portugal", "unidade": "kg|un|l|emb", "categoria": "categoria mais provável" }
Regras:
- "nome": alimento genérico (ex.: "Peito de Frango", "Iogurte Natural", "Banana") — sem marcas, embalagens ou códigos.
- "unidade": kg (peso), un (unidades contáveis como ovos), l (líquidos), emb (embalagens).
- "categoria": escolhe UMA desta lista: ${categories.map((c) => c.name).join(', ')}.
- Se a imagem não contiver um alimento/produto de supermercado, devolve { "nome": null }.`

    const raw = await vision(prompt, body.image)
    if (!raw) {
      return NextResponse.json({ error: 'Não foi possível analisar a foto agora. Tenta novamente.' }, { status: 502 })
    }
    const parsed = extractJson<ParsedProduct>(raw)
    const name = (parsed?.nome ?? parsed?.name ?? '').trim()
    if (!name) {
      return NextResponse.json(
        { error: 'Não reconheci um produto de supermercado na foto. Tenta enquadrar melhor o alimento.' },
        { status: 422 },
      )
    }

    const ingredients = (await db.ingredient.findMany({
      include: { category: true },
      orderBy: { name: 'asc' },
    })) as IngredientRow[]

    const scored = ingredients
      .map((ing) => ({ ing, score: similarity(name, ing.name) }))
      .sort((a, b) => b.score - a.score)
    const best = scored[0]
    const matched = best && best.score >= 0.55 ? best.ing : null

    const guessCategoryName = parsed?.categoria ?? parsed?.category ?? null
    const guessCategory = categories.find(
      (c) => normalizeText(c.name) === normalizeText(guessCategoryName ?? ''),
    )

    try {
      await db.aiLog.create({
        data: { householdId: body.householdId ?? null, type: 'ocr_produto', detail: name },
      })
    } catch {
      // analytics não bloqueia
    }

    return NextResponse.json({
      name,
      unit: parsed?.unidade ?? parsed?.unit ?? matched?.unit ?? 'un',
      categoryId: matched?.categoryId ?? guessCategory?.id ?? null,
      ingredientId: matched?.id ?? null,
      confidence: best ? Math.round(best.score * 100) : 0,
      suggestions: scored
        .filter((s) => s.score > 0.2)
        .slice(0, 4)
        .map((s) => ({
          id: s.ing.id,
          name: s.ing.name,
          unit: s.ing.unit,
          category: s.ing.category
            ? { id: s.ing.category.id, name: s.ing.category.name, icon: s.ing.category.icon }
            : null,
        })),
    })
  } catch (e) {
    console.error('[ocr/product]', e)
    return NextResponse.json({ error: 'Erro ao analisar a foto do produto' }, { status: 500 })
  }
}
