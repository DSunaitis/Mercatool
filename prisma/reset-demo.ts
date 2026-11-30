/**
 * Reset dos dados dinâmicos (mantém catálogo) e volta a semear a demo.
 * Executar: bun prisma/reset-demo.ts
 */
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  console.log('A limpar dados dinâmicos...')
  await db.shoppingItem.deleteMany({})
  await db.shoppingList.deleteMany({})
  await db.meal.deleteMany({})
  await db.mealPlan.deleteMany({})
  await db.pantryItem.deleteMany({})
  await db.consumptionLog.deleteMany({})
  await db.aiLog.deleteMany({})
  await db.resident.deleteMany({})
  await db.household.deleteMany({})
  await db.user.deleteMany({})
  const iaRecipes = await db.recipe.findMany({ where: { source: 'ia' } })
  for (const r of iaRecipes) {
    await db.recipeIngredient.deleteMany({ where: { recipeId: r.id } })
    await db.recipe.delete({ where: { id: r.id } })
  }
  console.log('Reset concluído. Executa agora: bun prisma/seed.ts')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
