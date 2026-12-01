// GET /api/recipes/creators?householdId= — Receitas de Influencers e Chefs renomados
// Plataforma participativa: aberto a todos os utilizadores registados
// (apoio ao Creator Economy, sem barreira de acesso).
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeRecipe } from '@/lib/mercatool'
import type { CreatorsRecipesDTO, CreatorProfileDTO, RecipeDTO } from '@/lib/types'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const hh = await db.household.findUnique({ where: { id: householdId }, include: { user: true } })
    if (!hh) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const creators = await db.creator.findMany({
      orderBy: { rating: 'desc' },
      include: { _count: { select: { recipes: { where: { source: 'creator', deletedAt: null } } } } },
    })

    const creatorRecipes = await db.recipe.findMany({
      where: { source: 'creator', deletedAt: null },
      include: { ingredients: { include: { ingredient: true } }, creator: true },
      orderBy: { createdAt: 'desc' },
    })

    const recipes: RecipeDTO[] = creatorRecipes.map((r) => ({ ...serializeRecipe(r), locked: false }))

    const creatorProfiles: CreatorProfileDTO[] = creators
      .filter((c) => c._count.recipes > 0)
      .map((c) => ({
        id: c.id,
        handle: c.handle,
        displayName: c.displayName,
        bio: c.bio,
        verified: c.verified,
        rating: c.rating,
        recipeCount: c._count.recipes,
      }))

    const dto: CreatorsRecipesDTO = {
      creators: creatorProfiles,
      recipes,
    }
    return NextResponse.json(dto)
  } catch (e) {
    console.error('[recipes/creators]', e)
    return NextResponse.json({ error: 'Erro ao carregar receitas de criadores' }, { status: 500 })
  }
}
