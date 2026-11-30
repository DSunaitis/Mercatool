/**
 * Seed Admin MercaTool — dados completos para o agregado do utilizador admin.
 * Dá ao painel do admin a mesma visão enriquecida do utilizador demo:
 * residentes, inventário, plano de refeições (semana ISO), lista de compras,
 * logs de consumo (30 dias), preferências, ligações a mercados, histórico de
 * poupança (6 meses), histórico de compras, contas de fidelização e eventos.
 *
 * Executar: bun prisma/seed-admin.ts   (idempotente — pode correr várias vezes)
 */
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

function daysFromNow(days: number): Date {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(12, 0, 0, 0)
  return d
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

function hoursAgo(h: number): Date {
  return new Date(Date.now() - h * 3600 * 1000)
}

// Fator de preço por supermercado (uniforme com prisma/seed.ts)
const MARKET_FACTORS: Record<string, number> = {
  'Mercadona': 0.95,
  'Lidl': 0.85,
  'Aldi': 0.86,
  'Pingo Doce': 1.0,
  'Continente': 0.98,
  'Auchan': 0.97,
  'Intermarché': 1.08,
  'El Corte Inglés': 1.14,
  'Spar': 1.12,
}

const BRAND_BY_MARKET: Record<string, string> = {
  'Continente': 'Continente',
  'Pingo Doce': 'Pingo Doce',
  'Lidl': 'Milbona',
  'Auchan': 'Auchan',
  'Mercadona': 'Hacendado',
  'Intermarché': 'Intermarché',
  'Aldi': 'Búfalo',
  'Spar': 'Spar',
}

// Residentes do agregado admin — família de 3 (equipe técnica a testar cenário realista)
const ADMIN_RESIDENTS = [
  {
    name: 'Rui',
    age: 38,
    height: 178,
    weight: 84,
    preferences: JSON.stringify(['Portuguesa', 'Mediterrânica']),
    restrictions: JSON.stringify([]),
    allergies: JSON.stringify([]),
    bannedFoods: JSON.stringify(['Cenoura']),
    objective: 'Reduzir desperdício',
  },
  {
    name: 'Marta',
    age: 36,
    height: 164,
    weight: 58,
    preferences: JSON.stringify(['Italiana', 'Vegetariana']),
    restrictions: JSON.stringify(['Vegetariano']),
    allergies: JSON.stringify(['Frutos secos']),
    bannedFoods: JSON.stringify([]),
    objective: 'Comer saudável',
  },
  {
    name: 'Afonso',
    age: 10,
    height: 141,
    weight: 36,
    preferences: JSON.stringify(['Portuguesa', 'Italiana']),
    restrictions: JSON.stringify([]),
    allergies: JSON.stringify([]),
    bannedFoods: JSON.stringify(['Brócolos']),
    objective: 'Crescer saudável',
  },
]

// Inventário admin — fogão de família de 3, cobre os 5 locais do Motor de
// Inventário Inteligente (inclui Congelador). Mistura: a expirar, abaixo do
// mínimo e não perecíveis.
const ADMIN_PANTRY: { name: string; quantity: number; min: number; days: number | null; location: string }[] = [
  { name: 'Peito de Frango', quantity: 1.4, min: 0.5, days: 2, location: 'Frigorífico' },
  { name: 'Salmão', quantity: 0.5, min: 0.3, days: 1, location: 'Frigorífico' },
  { name: 'Ovos', quantity: 18, min: 12, days: 10, location: 'Frigorífico' },
  { name: 'Leite', quantity: 0.8, min: 2, days: 4, location: 'Frigorífico' },
  { name: 'Iogurte', quantity: 8, min: 4, days: 7, location: 'Frigorífico' },
  { name: 'Queijo', quantity: 0.3, min: 0.2, days: 14, location: 'Frigorífico' },
  { name: 'Manteiga', quantity: 0.25, min: 0.15, days: 30, location: 'Frigorífico' },
  { name: 'Alface', quantity: 1, min: 1, days: 2, location: 'Frigorífico' },
  { name: 'Tomate', quantity: 0.4, min: 0.5, days: 3, location: 'Frigorífico' },
  { name: 'Courgette', quantity: 0.6, min: 0.3, days: 5, location: 'Frigorífico' },
  { name: 'Cebola', quantity: 1.2, min: 0.5, days: 18, location: 'Despensa' },
  { name: 'Alho', quantity: 2, min: 1, days: 25, location: 'Despensa' },
  { name: 'Batata Palha', quantity: 1.8, min: 1, days: 20, location: 'Despensa' },
  { name: 'Arroz Agulha', quantity: 2.0, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Massa Esparguete', quantity: 0.4, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Massa Penne', quantity: 1.0, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Atum (lata)', quantity: 6, min: 2, days: null, location: 'Despensa' },
  { name: 'Azeite', quantity: 0.6, min: 0.3, days: null, location: 'Despensa' },
  { name: 'Sal', quantity: 0.9, min: 0.2, days: null, location: 'Despensa' },
  { name: 'Molho de Soja', quantity: 0.3, min: 0.1, days: null, location: 'Despensa' },
  { name: 'Café', quantity: 40, min: 20, days: null, location: 'Despensa' },
  { name: 'Ervilhas Congeladas', quantity: 0.9, min: 0.4, days: 90, location: 'Congelador' },
  { name: 'Maçã', quantity: 1.5, min: 0.5, days: 9, location: 'Fruitaria' },
  { name: 'Banana', quantity: 0.7, min: 0.5, days: 2, location: 'Fruitaria' },
  { name: 'Laranja', quantity: 2.0, min: 0.5, days: 6, location: 'Fruitaria' },
  { name: 'Pão', quantity: 1, min: 2, days: 1, location: 'Padaria' },
]

// Hábitos semanais para logs de consumo (família de 3 — volumetria inferior ao demo de 4)
const ADMIN_HABITS: { name: string; perWeek: number; unit: string }[] = [
  { name: 'Ovos', perWeek: 14, unit: 'un' },
  { name: 'Leite', perWeek: 5, unit: 'L' },
  { name: 'Peito de Frango', perWeek: 2.5, unit: 'kg' },
  { name: 'Salmão', perWeek: 0.6, unit: 'kg' },
  { name: 'Tomate', perWeek: 1.4, unit: 'kg' },
  { name: 'Arroz Agulha', perWeek: 0.9, unit: 'kg' },
  { name: 'Massa Penne', perWeek: 0.7, unit: 'kg' },
  { name: 'Banana', perWeek: 1.2, unit: 'kg' },
  { name: 'Maçã', perWeek: 1.0, unit: 'kg' },
  { name: 'Pão', perWeek: 5, unit: 'un' },
  { name: 'Iogurte', perWeek: 6, unit: 'un' },
  { name: 'Café', perWeek: 24, unit: 'un' },
  { name: 'Queijo', perWeek: 0.4, unit: 'kg' },
]

// Histórico mensal de poupança (6 meses — tendência ascendente, valores próprios do admin)
const ADMIN_SAVINGS: { monthsBack: number; spent: number; saved: number; best: string; maxDiffProduct: string; maxDiffValue: number; avgPct: number }[] = [
  { monthsBack: 5, spent: 98.4, saved: 7.2, best: 'Lidl', maxDiffProduct: 'Massa Penne', maxDiffValue: 0.95, avgPct: 7.3 },
  { monthsBack: 4, spent: 106.9, saved: 9.85, best: 'Mercadona', maxDiffProduct: 'Azeite', maxDiffValue: 1.2, avgPct: 9.2 },
  { monthsBack: 3, spent: 111.3, saved: 12.4, best: 'Lidl', maxDiffProduct: 'Café', maxDiffValue: 1.45, avgPct: 11.1 },
  { monthsBack: 2, spent: 118.7, saved: 15.9, best: 'Continente', maxDiffProduct: 'Salmão', maxDiffValue: 1.9, avgPct: 13.4 },
  { monthsBack: 1, spent: 124.5, saved: 19.6, best: 'Lidl', maxDiffProduct: 'Azeite', maxDiffValue: 2.15, avgPct: 15.7 },
  { monthsBack: 0, spent: 129.8, saved: 22.15, best: 'Continente', maxDiffProduct: 'Salmão', maxDiffValue: 2.4, avgPct: 17.1 },
]

// Histórico de compras (6 meses, com tendência de subida — igual ao padrão do demo)
const ADMIN_PURCHASES: { daysBack: number; market: string; items: [string, number][] }[] = [
  { daysBack: 170, market: 'Continente', items: [['Leite', 6], ['Ovos', 12], ['Arroz Agulha', 1], ['Café', 30], ['Sal', 1]] },
  { daysBack: 148, market: 'Lidl', items: [['Massa Penne', 2], ['Leite', 6], ['Iogurte', 8], ['Banana', 1]] },
  { daysBack: 126, market: 'Pingo Doce', items: [['Azeite', 1], ['Ovos', 12], ['Peito de Frango', 1.5], ['Tomate', 1]] },
  { daysBack: 102, market: 'Continente', items: [['Leite', 6], ['Café', 30], ['Massa Esparguete', 2], ['Maçã', 1]] },
  { daysBack: 84, market: 'Mercadona', items: [['Leite', 6], ['Arroz Agulha', 1], ['Atum (lata)', 6], ['Cebola', 1]] },
  { daysBack: 61, market: 'Lidl', items: [['Massa Penne', 2], ['Iogurte', 8], ['Queijo', 0.4], ['Laranja', 2]] },
  { daysBack: 45, market: 'Continente', items: [['Leite', 6], ['Ovos', 12], ['Salmão', 0.6], ['Ervilhas Congeladas', 1]] },
  { daysBack: 29, market: 'Pingo Doce', items: [['Café', 30], ['Peito de Frango', 1.5], ['Batata Palha', 2], ['Manteiga', 0.3]] },
  { daysBack: 14, market: 'Auchan', items: [['Leite', 6], ['Iogurte', 8], ['Pão', 4], ['Banana', 1]] },
  { daysBack: 4, market: 'Continente', items: [['Leite', 6], ['Ovos', 12], ['Azeite', 1], ['Massa Penne', 2], ['Courgette', 0.6]] },
]

// Contas de fidelização (tarefa O — ocupa o separador Fidelização do admin)
const ADMIN_LOYALTY: { market: string; program: string; holderName: string; cardNumber: string; status: string }[] = [
  { market: 'Continente', program: 'Cartão Continente', holderName: 'Rui Admin', cardNumber: 'CC-841199**2245', status: 'sincronizado' },
  { market: 'Pingo Doce', program: 'Cartão Poupa Mais', holderName: 'Rui Admin', cardNumber: 'PM-557820**1093', status: 'registado' },
]

// Eventos de produto (analytics do painel admin) associados à própria conta admin
const ADMIN_EVENTS: { type: string; detail: string; hoursBack: number }[] = [
  { type: 'admin_access', detail: '/api/admin/analytics', hoursBack: 2 },
  { type: 'login', detail: 'email', hoursBack: 2 },
  { type: 'compare', detail: '8 mercados', hoursBack: 5 },
  { type: 'optimal', detail: 'economia €6,12', hoursBack: 5 },
  { type: 'recipe_view', detail: 'Salmão no Forno com Ervilhas', hoursBack: 8 },
  { type: 'meal_completed', detail: 'jantar', hoursBack: 20 },
  { type: 'list_generated', detail: 'Semana atual', hoursBack: 30 },
  { type: 'admin_access', detail: '/api/admin/ean', hoursBack: 49 },
  { type: 'login', detail: 'email', hoursBack: 50 },
  { type: 'recipe_view', detail: 'Penne ao Pesto', hoursBack: 54 },
]

async function main() {
  console.log('A semear dados do utilizador admin...')

  const adminUser = await db.user.findUnique({ where: { email: 'admin@mercatool.pt' } })
  if (!adminUser) {
    throw new Error('Utilizador admin@mercatool.pt não existe — corre primeiro: bun prisma/seed.ts')
  }
  const hh = await db.household.upsert({
    where: { userId: adminUser.id },
    update: { composition: 'casal+filhos', objective: 'Reduzir desperdício' },
    create: { userId: adminUser.id, name: 'Equipa MercaTool AI', composition: 'casal+filhos', objective: 'Reduzir desperdício' },
  })
  console.log(`Agregado: ${hh.name} (${hh.id})`)

  // Mapas do catálogo (criados pelo seed.ts)
  const ingredients = await db.ingredient.findMany()
  const ingMap = new Map(ingredients.map((i) => [i.name, { id: i.id, unit: i.unit, category: i.category ?? null }]))
  const markets = await db.supermarket.findMany()
  const marketMap = new Map(markets.map((m) => [m.name, m.id]))
  const recipes = await db.recipe.findMany({ select: { id: true, name: true } })
  const recipeMap = new Map(recipes.map((r) => [r.name, r.id]))
  const anyRecipe = recipes[0]?.id
  if (!anyRecipe) throw new Error('Sem receitas — corre primeiro: bun prisma/seed.ts')

  // 1. Residentes (recriados a cada execução para manter coerência)
  await db.resident.deleteMany({ where: { householdId: hh.id } })
  await db.resident.createMany({ data: ADMIN_RESIDENTS.map((r) => ({ ...r, householdId: hh.id })) })
  console.log(`Residentes: ${ADMIN_RESIDENTS.length}`)

  // 2. Inventário (recriado a cada execução — parte do stock já consumido, como no demo)
  await db.pantryItem.deleteMany({ where: { householdId: hh.id } })
  let pantryCount = 0
  for (const p of ADMIN_PANTRY) {
    const ing = ingMap.get(p.name)
    if (!ing) continue
    await db.pantryItem.create({
      data: {
        householdId: hh.id,
        ingredientId: ing.id,
        quantity: Math.round(p.quantity * 0.6 * 100) / 100,
        unit: ing.unit,
        minQuantity: p.min,
        expirationDate: p.days === null ? null : daysFromNow(p.days),
        location: p.location,
      },
    })
    pantryCount++
  }
  console.log(`Inventário: ${pantryCount} produtos`)

  // 3. Plano de refeições: hoje + semana ISO completa (segunda a domingo)
  const today = startOfToday()
  const todayExists = await db.mealPlan.findFirst({ where: { householdId: hh.id, date: today } })
  if (!todayExists) {
    const plan = await db.mealPlan.create({ data: { householdId: hh.id, date: today } })
    const preferred: [string, string][] = [
      ['pequeno-almoco', 'Omelete de Legumes'],
      ['almoco', 'Frango Grelhado com Arroz e Brócolos'],
      ['jantar', 'Atum à Portuguesa'],
    ]
    for (const [mealType, recipeName] of preferred) {
      const recipeId = recipeMap.get(recipeName) ?? anyRecipe
      await db.meal.create({ data: { mealPlanId: plan.id, recipeId, mealType, status: 'pendente' } })
    }
  }
  const isoMonday = (() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    const day = d.getDay()
    d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day))
    return d
  })()
  let weekPlans = 0
  for (let day = 0; day < 7; day++) {
    const date = new Date(isoMonday)
    date.setDate(date.getDate() + day)
    const exists = await db.mealPlan.findFirst({ where: { householdId: hh.id, date } })
    if (exists) continue
    const plan = await db.mealPlan.create({ data: { householdId: hh.id, date } })
    const meals: [string, number][] = [
      ['pequeno-almoco', day % recipes.length],
      ['almoco', (day * 2 + 1) % recipes.length],
      ['jantar', (day * 3 + 2) % recipes.length],
    ]
    for (const [mealType, recipeIndex] of meals) {
      const recipeId = recipes[recipeIndex]?.id ?? anyRecipe
      await db.meal.create({ data: { mealPlanId: plan.id, recipeId, mealType, status: 'pendente' } })
    }
    weekPlans++
  }
  console.log(`Planos de refeição: hoje${weekPlans > 0 ? ` + ${weekPlans} dias da semana` : ''}`)

  // 4. Lista de compras ativa (Continente) com motivos variados
  const existingList = await db.shoppingList.findFirst({ where: { householdId: hh.id, status: 'ativa' } })
  if (!existingList) {
    const list = await db.shoppingList.create({
      data: { householdId: hh.id, status: 'ativa', marketId: marketMap.get('Continente') ?? null },
    })
    const items: [string, number, string][] = [
      ['Leite', 2, 'Stock abaixo do mínimo'],
      ['Pão', 4, 'Semana seguinte'],
      ['Tomate', 1, 'Plano de refeições'],
      ['Massa Esparguete', 1, 'Stock abaixo do mínimo'],
      ['Salmão', 0.6, 'Plano de refeições'],
    ]
    for (const [name, qty, reason] of items) {
      const ing = ingMap.get(name)
      if (ing) await db.shoppingItem.create({ data: { listId: list.id, ingredientId: ing.id, quantity: qty, unit: ing.unit, reason } })
    }
    console.log('Lista de compras: 5 artigos (Continente)')
  }

  // 5. Logs de consumo dos últimos 30 dias (aprendizagem IA — só se não existirem)
  const existingLogs = await db.consumptionLog.count({ where: { householdId: hh.id } })
  if (existingLogs === 0) {
    const logs: {
      householdId: string
      ingredientName: string
      category: string | null
      quantity: number
      unit: string
      type: string
      createdAt: Date
    }[] = []
    for (let day = 30; day >= 1; day--) {
      const date = new Date()
      date.setDate(date.getDate() - day)
      date.setHours(19, 30, 0, 0)
      for (const h of ADMIN_HABITS) {
        const ing = ingMap.get(h.name)
        if (!ing) continue
        const dailyQty = (h.perWeek / 7) * (0.8 + ((day * 17 + h.name.length) % 9) / 10)
        logs.push({
          householdId: hh.id,
          ingredientName: h.name,
          category: ing.category,
          quantity: Math.round(dailyQty * 100) / 100,
          unit: h.unit,
          type: day % 10 === 0 ? 'desperdicio' : 'consumo',
          createdAt: date,
        })
      }
    }
    await db.consumptionLog.createMany({ data: logs })
    console.log(`Logs de consumo: ${logs.length} registos (30 dias)`)
  }

  // 6. Preferências: mercado principal Continente + popups de ajuda já vistos
  const continenteId = marketMap.get('Continente') ?? null
  await db.userPreferences.upsert({
    where: { householdId: hh.id },
    update: { preferredMarketId: continenteId, showMarketHelp: false, showCartHelp: false, showWeeklyListHelp: false, showOptimalHelp: false, showSavingsHelp: false },
    create: { householdId: hh.id, preferredMarketId: continenteId, showMarketHelp: false, showCartHelp: false, showWeeklyListHelp: false, showOptimalHelp: false, showSavingsHelp: false },
  })

  // 7. Ligações a mercados: Continente e Pingo Doce ligados, resto desligado
  const connections: { market: string; email: string; status: string }[] = [
    { market: 'Continente', email: 'admin@mercatool.pt', status: 'ligado' },
    { market: 'Pingo Doce', email: 'admin@mercatool.pt', status: 'ligado' },
    { market: 'Lidl', email: '', status: 'desligado' },
    { market: 'Mercadona', email: '', status: 'desligado' },
  ]
  for (const c of connections) {
    const supId = marketMap.get(c.market)
    if (!supId) continue
    await db.marketConnection.upsert({
      where: { householdId_supermarketId: { householdId: hh.id, supermarketId: supId } },
      update: { email: c.email || null, status: c.status, connectedAt: c.status === 'ligado' ? new Date() : null },
      create: { householdId: hh.id, supermarketId: supId, email: c.email || null, status: c.status, connectedAt: c.status === 'ligado' ? new Date() : null },
    })
  }
  console.log('Ligações: Continente + Pingo Doce ligados')

  // 8. Histórico mensal de poupança (6 meses)
  const nowDate = new Date()
  for (const s of ADMIN_SAVINGS) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - s.monthsBack, 1)
    const year = d.getFullYear()
    const month = d.getMonth() + 1
    const bestId = marketMap.get(s.best) ?? null
    await db.savingsRecord.upsert({
      where: { householdId_year_month: { householdId: hh.id, year, month } },
      update: { totalSpent: s.spent, totalSaved: s.saved, bestMarketId: bestId, maxDiffProduct: s.maxDiffProduct, maxDiffValue: s.maxDiffValue, avgEconomyPct: s.avgPct },
      create: { householdId: hh.id, year, month, totalSpent: s.spent, totalSaved: s.saved, bestMarketId: bestId, maxDiffProduct: s.maxDiffProduct, maxDiffValue: s.maxDiffValue, avgEconomyPct: s.avgPct },
    })
  }
  console.log('Poupança: 6 meses de histórico')

  // 9. Histórico de compras (recriado a cada execução — totals com tendência de subida)
  await db.purchase.deleteMany({ where: { householdId: hh.id } })
  for (const seed of ADMIN_PURCHASES) {
    const marketId = marketMap.get(seed.market)
    if (!marketId) continue
    const factor = MARKET_FACTORS[seed.market] ?? 1
    let total = 0
    const lines: { ingredientId: string; name: string; brand: string | null; quantity: number; unit: string; unitPrice: number; lineTotal: number }[] = []
    for (const [name, qty] of seed.items) {
      const ing = ingMap.get(name)
      if (!ing) continue
      // preço base do catálogo como referência (Price base × fator de mercado)
      const priceRecord = await db.price.findUnique({
        where: { ingredientId_supermarketId: { ingredientId: ing.id, supermarketId: marketId } },
        select: { price: true },
      })
      const trendFactor = 1 + (170 - seed.daysBack) / 170 * 0.08
      const unitPrice = Math.round((priceRecord?.price ?? 1) * trendFactor * 100) / 100
      const lineTotal = Math.round(unitPrice * qty * 100) / 100
      total += lineTotal
      lines.push({ ingredientId: ing.id, name, brand: BRAND_BY_MARKET[seed.market] ?? null, quantity: qty, unit: ing.unit, unitPrice, lineTotal })
    }
    const purchasedAt = new Date()
    purchasedAt.setDate(purchasedAt.getDate() - seed.daysBack)
    await db.purchase.create({
      data: {
        householdId: hh.id,
        marketId,
        storeName: seed.market,
        source: 'lista',
        purchasedAt,
        total: Math.round(total * 100) / 100,
        items: { create: lines },
      },
    })
  }
  console.log(`Compras: ${ADMIN_PURCHASES.length} registos (6 meses)`)

  // 10. Contas de fidelização (Cartão Continente sincronizado + Poupa Mais registado)
  for (const l of ADMIN_LOYALTY) {
    const supId = marketMap.get(l.market)
    if (!supId) continue
    await db.loyaltyAccount.upsert({
      where: { householdId_supermarketId: { householdId: hh.id, supermarketId: supId } },
      update: { program: l.program, holderName: l.holderName, cardNumber: l.cardNumber, status: l.status, syncedAt: l.status === 'sincronizado' ? new Date() : null },
      create: { householdId: hh.id, supermarketId: supId, program: l.program, holderName: l.holderName, cardNumber: l.cardNumber, status: l.status, syncedAt: l.status === 'sincronizado' ? new Date() : null },
    })
  }
  console.log('Fidelização: Cartão Continente + Poupa Mais')

  // 11. Eventos de produto (analytics) — acrescentados apenas se a conta não tiver
  const adminEventCount = await db.event.count({ where: { userId: adminUser.id, type: 'admin_access' } })
  if (adminEventCount < 2) {
    await db.event.createMany({
      data: ADMIN_EVENTS.map((e) => ({ userId: adminUser.id, type: e.type, detail: e.detail, createdAt: hoursAgo(e.hoursBack) })),
    })
    console.log(`Eventos: ${ADMIN_EVENTS.length} registos de analytics`)
  }

  console.log('Seed admin concluído.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
