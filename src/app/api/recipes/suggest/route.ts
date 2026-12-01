// POST /api/recipes/suggest — IA gera receitas com base no stock
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { llm, extractJson } from '@/lib/ai'
import { serializeRecipe, getBannedNames } from '@/lib/mercatool'
import { getPortalSettings } from '@/lib/settings'
import type { RecipeDTO } from '@/lib/types'

interface AiRecipe {
  name?: string
  description?: string
  mealType?: string
  timeMinutes?: number
  calories?: number
  ingredients?: { name?: string; quantity?: number; unit?: string }[]
  steps?: string[]
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      mealType?: string
      count?: number
    }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    // Gate de inteligência: receitas IA podem ser desativadas pelo admin
    if (!(await getPortalSettings()).aiRecipesEnabled) {
      return NextResponse.json(
        { error: 'As sugestões de receitas IA estão temporariamente desativadas pelo administrador.', code: 'AI_DISABLED' },
        { status: 403 },
      )
    }

    const household = await db.household.findUnique({
      where: { id: body.householdId },
      include: { residents: true },
    })
    if (!household) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const [pantry, banned] = await Promise.all([
      db.pantryItem.findMany({ where: { householdId: body.householdId }, include: { ingredient: true } }),
      getBannedNames(body.householdId),
    ])

    const pantryList = pantry.map((p) => `${p.ingredient.name}: ${p.quantity} ${p.unit}`).join(', ') || 'despensa vazia'
    const resident = household.residents[0]
    const allAllergies = household.residents.flatMap((r) => JSON.parse(r.allergies || '[]') as string[])
    const allBanned = household.residents.flatMap((r) => JSON.parse(r.bannedFoods || '[]') as string[])
    const allRestrictions = household.residents.flatMap((r) => JSON.parse(r.restrictions || '[]') as string[])

    const count = Math.min(Math.max(body.count ?? 2, 1), 3)
    const system = `És o chef IA do MercaTool, app de gestão alimentar portuguesa. Cria receitas realistas e caseiras (estilo português/mediterrânico) usando prioritariamente o stock indicado. Considera: alergias (${allAllergies.join(', ') || 'nenhuma'}), alimentos proibidos (${allBanned.join(', ') || 'nenhum'}), restrições (${allRestrictions.join(', ') || 'nenhuma'}) e objetivo (${household.objective ?? 'equilíbrio'}). Responde APENAS com JSON válido, sem texto extra, no formato:
{"recipes":[{"name":"...","description":"...","mealType":"pequeno-almoco|almoco|jantar","timeMinutes":20,"calories":500,"ingredients":[{"name":"nome exato do stock quando possível","quantity":0.2,"unit":"kg"}],"steps":["passo 1","passo 2"]}]}`
    const user = `Stock disponível: ${pantryList}. Estilo preferido: ${resident ? JSON.parse(resident.preferences || '[]').join(', ') || 'portuguesa' : 'portuguesa'}. Tipo de refeição: ${body.mealType || 'qualquer'}. Cria ${count} receitas.`

    const reply = await llm([
      { role: 'assistant', content: system },
      { role: 'user', content: user },
    ])
    if (!reply) {
      return NextResponse.json({ error: 'A IA não conseguiu gerar receitas. Tenta novamente.' }, { status: 502 })
    }

    const parsed = extractJson<{ recipes?: AiRecipe[] } | AiRecipe[]>(reply)
    const rawRecipes = Array.isArray(parsed) ? parsed : parsed?.recipes
    if (!rawRecipes || rawRecipes.length === 0) {
      return NextResponse.json({ error: 'Resposta inválida da IA. Tenta novamente.' }, { status: 502 })
    }

    const savedRecipes: RecipeDTO[] = []
    for (const raw of rawRecipes.slice(0, count)) {
      if (!raw?.name) continue
      const steps = (raw.steps ?? []).filter((s) => typeof s === 'string' && s.trim()).slice(0, 10)
      const mealType = ['pequeno-almoco', 'almoco', 'jantar'].includes(raw.mealType ?? '')
        ? raw.mealType!
        : body.mealType || 'almoco'

      const recipe = await db.recipe.create({
        data: {
          name: raw.name.slice(0, 80),
          description: raw.description?.slice(0, 200) ?? null,
          steps: JSON.stringify(steps),
          mealType,
          timeMinutes: Math.min(Math.max(Math.round(raw.timeMinutes ?? 25), 5), 180),
          calories: Math.min(Math.max(Math.round(raw.calories ?? 500), 50), 2000),
          isPremium: false,
          source: 'ia',
        },
      })

      for (const ri of raw.ingredients ?? []) {
        if (!ri?.name) continue
        let ing = await db.ingredient.findFirst({ where: { name: { equals: ri.name.trim() } } })
        if (!ing) {
          ing = await db.ingredient.findFirst({ where: { name: { contains: ri.name.trim() } } })
        }
        if (!ing) {
          ing = await db.ingredient.create({
            data: { name: ri.name.trim().slice(0, 60), unit: ri.unit === 'un' ? 'un' : ri.unit === 'L' ? 'L' : 'kg' },
          })
        }
        await db.recipeIngredient.create({
          data: {
            recipeId: recipe.id,
            ingredientId: ing.id,
            quantity: Math.max(Math.round((ri.quantity ?? 0.1) * 1000) / 1000, 0.001),
            unit: ri.unit ?? ing.unit,
          },
        })
      }

      const full = await db.recipe.findUnique({
        where: { id: recipe.id },
        include: { ingredients: { include: { ingredient: true } } },
      })
      if (full) savedRecipes.push(serializeRecipe(full))
    }

    await db.aiLog.create({
      data: { householdId: body.householdId, type: 'receita', detail: `${savedRecipes.length} receitas geradas` },
    })

    // Filtra receitas com ingredientes proibidos
    const bannedLower = banned.map((b) => b.toLowerCase())
    const safeRecipes = savedRecipes.filter((r) =>
      r.ingredients.every((ri) => !bannedLower.some((b) => ri.ingredient.name.toLowerCase().includes(b))),
    )

    return NextResponse.json({ recipes: safeRecipes.length > 0 ? safeRecipes : savedRecipes })
  } catch (e) {
    console.error('[recipes/suggest]', e)
    return NextResponse.json({ error: 'Erro ao gerar receitas com IA' }, { status: 500 })
  }
}
