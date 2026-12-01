/**
 * Seed MercaTool AI - dados iniciais para testes (MVP 1.0)
 * Executar: bun prisma/seed.ts
 */
import { PrismaClient } from '@prisma/client'
import { hashPassword } from '../src/lib/password'

const db = new PrismaClient()

function daysFromNow(days: number): Date {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(12, 0, 0, 0)
  return d
}

// Variação determinística de preço por (ingrediente, mercado) — ±25% —
// cria vencedores por produto (promos típicas de cada cadeia)
function priceJitter(ingId: string, marketName: string): number {
  let h = 0
  const s = ingId + marketName
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return 0.75 + (h % 51) / 100
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

// Fator de preço por supermercado (Lidl/Aldi mais baratos, El Corte Inglés mais caro)
// Os 4 mercados da Compra Ótima têm níveis próximos — o vencedor varia por produto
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

// FASE 2.3 — catálogo de mercados: metadata de carrinho, portes, pedido mínimo e distância
// hasApi = API de carrinho disponível (Fase 1: continente/pingodoce/auchan live + mercadona carrinho)
interface MarketSeed {
  name: string
  slug: string
  website: string
  color: string
  hasApi: boolean
  integrationPending: boolean
  deliveryFee: number
  minOrderValue: number
  distanceKm: number
}

const MARKETS: MarketSeed[] = [
  { name: 'Continente', slug: 'continente', website: 'https://www.continente.pt', color: '#D8232A', hasApi: true, integrationPending: false, deliveryFee: 4.9, minOrderValue: 35, distanceKm: 3.2 },
  { name: 'Pingo Doce', slug: 'pingodoce', website: 'https://www.pingodoce.pt', color: '#2E7D32', hasApi: true, integrationPending: false, deliveryFee: 3.9, minOrderValue: 30, distanceKm: 2.1 },
  { name: 'Mercadona', slug: 'mercadona', website: 'https://www.mercadona.pt', color: '#4CAF50', hasApi: true, integrationPending: false, deliveryFee: 3.0, minOrderValue: 25, distanceKm: 5.6 },
  { name: 'Auchan', slug: 'auchan', website: 'https://www.auchan.pt', color: '#B51818', hasApi: true, integrationPending: false, deliveryFee: 4.5, minOrderValue: 30, distanceKm: 7.8 },
  { name: 'Lidl', slug: 'lidl', website: 'https://www.lidl.pt', color: '#E3A008', hasApi: false, integrationPending: true, deliveryFee: 3.49, minOrderValue: 30, distanceKm: 6.0 },
  { name: 'Aldi', slug: 'aldi', website: 'https://www.aldi.pt', color: '#7A1FA2', hasApi: false, integrationPending: true, deliveryFee: 2.99, minOrderValue: 25, distanceKm: 8.2 },
  { name: 'Intermarché', slug: 'intermarche', website: 'https://www.intermarche.pt', color: '#E2001A', hasApi: false, integrationPending: true, deliveryFee: 4.99, minOrderValue: 40, distanceKm: 4.4 },
  { name: 'El Corte Inglés', slug: 'elcorteingles', website: 'https://www.elcorteingles.pt', color: '#3F3F46', hasApi: false, integrationPending: true, deliveryFee: 6.9, minOrderValue: 50, distanceKm: 9.5 },
  { name: 'Spar', slug: 'spar', website: 'https://www.spar.pt', color: '#E96A17', hasApi: false, integrationPending: true, deliveryFee: 4.99, minOrderValue: 30, distanceKm: 3.8 },
]

// Ligações demo: Continente e Auchan ligados, Mercadona não ligado (exemplo da especificação)
const CONNECTION_SEEDS: { market: string; email: string; status: string }[] = [
  { market: 'Continente', email: 'daniel.silva@gmail.com', status: 'ligado' },
  { market: 'Auchan', email: 'daniel.silva@gmail.com', status: 'ligado' },
  { market: 'Mercadona', email: '', status: 'desligado' },
  { market: 'Pingo Doce', email: '', status: 'desligado' },
]

// Histórico mensal de poupança (dashboard "A Minha Poupança") — últimos 6 meses, mês atual em último
const SAVINGS_SEEDS: { monthsBack: number; spent: number; saved: number; best: string; maxDiffProduct: string; maxDiffValue: number; avgPct: number }[] = [
  { monthsBack: 5, spent: 142.1, saved: 11.3, best: 'Pingo Doce', maxDiffProduct: 'Azeite', maxDiffValue: 1.85, avgPct: 7.9 },
  { monthsBack: 4, spent: 156.8, saved: 14.62, best: 'Mercadona', maxDiffProduct: 'Detergente', maxDiffValue: 1.4, avgPct: 9.3 },
  { monthsBack: 3, spent: 149.45, saved: 18.05, best: 'Mercadona', maxDiffProduct: 'Café', maxDiffValue: 1.6, avgPct: 12.1 },
  { monthsBack: 2, spent: 171.6, saved: 24.87, best: 'Mercadona', maxDiffProduct: 'Azeite', maxDiffValue: 2.1, avgPct: 14.5 },
  { monthsBack: 1, spent: 178.2, saved: 29.11, best: 'Auchan', maxDiffProduct: 'Azeite', maxDiffValue: 2.35, avgPct: 15.7 },
  { monthsBack: 0, spent: 187.3, saved: 32.44, best: 'Mercadona', maxDiffProduct: 'Azeite', maxDiffValue: 2.5, avgPct: 12.8 },
]

// Marca própria típica de cada supermercado (para nomes de produto em cache)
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

// Etiqueta de promoção típica de cada supermercado
const PROMO_LABEL_BY_MARKET: Record<string, string> = {
  'Continente': 'Cartão Continente -20%',
  'Pingo Doce': 'Semanaoka',
  'Lidl': 'Lidl Plus',
  'Auchan': 'Promo Auchan',
  'Mercadona': 'Abaixa preços',
  'Intermarché': 'Semana de poupança',
  'Aldi': 'Preço baixo',
  'Spar': 'Oferta da semana',
}

interface IngSeed {
  name: string
  unit: string
  category: string
  basePrice?: number
  barcode?: string
}

const CATEGORIES = [
  { name: 'Proteínas', icon: 'Beef' },
  { name: 'Vegetais', icon: 'Carrot' },
  { name: 'Frutas', icon: 'Apple' },
  { name: 'Laticínios', icon: 'Milk' },
  { name: 'Massas', icon: 'Wheat' },
  { name: 'Arroz', icon: 'Wheat' },
  { name: 'Congelados', icon: 'Snowflake' },
  { name: 'Bebidas', icon: 'CupSoda' },
  { name: 'Condimentos', icon: 'Droplets' },
  { name: 'Padaria', icon: 'Croissant' },
]

const INGREDIENTS: IngSeed[] = [
  // Proteínas
  { name: 'Peito de Frango', unit: 'kg', category: 'Proteínas', basePrice: 6.49, barcode: '5601234000011' },
  { name: 'Peru', unit: 'kg', category: 'Proteínas', basePrice: 7.29 },
  { name: 'Carne de Vaca', unit: 'kg', category: 'Proteínas', basePrice: 11.99 },
  { name: 'Ovos', unit: 'un', category: 'Proteínas', basePrice: 0.28, barcode: '5601234000028' },
  { name: 'Atum (lata)', unit: 'un', category: 'Proteínas', basePrice: 1.25, barcode: '5601234000035' },
  { name: 'Salmão', unit: 'kg', category: 'Proteínas', basePrice: 13.9 },
  // Vegetais
  { name: 'Tomate', unit: 'kg', category: 'Vegetais', basePrice: 1.89, barcode: '5601234000042' },
  { name: 'Alface', unit: 'un', category: 'Vegetais', basePrice: 0.99 },
  { name: 'Brócolos', unit: 'kg', category: 'Vegetais', basePrice: 2.29 },
  { name: 'Cenoura', unit: 'kg', category: 'Vegetais', basePrice: 1.19 },
  { name: 'Cebola', unit: 'kg', category: 'Vegetais', basePrice: 0.99 },
  { name: 'Pimento', unit: 'kg', category: 'Vegetais', basePrice: 2.49 },
  { name: 'Courgette', unit: 'kg', category: 'Vegetais', basePrice: 1.79 },
  // Frutas
  { name: 'Maçã', unit: 'kg', category: 'Frutas', basePrice: 1.59 },
  { name: 'Banana', unit: 'kg', category: 'Frutas', basePrice: 1.29 },
  { name: 'Laranja', unit: 'kg', category: 'Frutas', basePrice: 1.45 },
  // Laticínios
  { name: 'Leite', unit: 'L', category: 'Laticínios', basePrice: 0.95, barcode: '5601234000059' },
  { name: 'Iogurte', unit: 'un', category: 'Laticínios', basePrice: 0.45 },
  { name: 'Queijo', unit: 'kg', category: 'Laticínios', basePrice: 8.99 },
  { name: 'Manteiga', unit: 'kg', category: 'Laticínios', basePrice: 2.99 },
  // Massas / Arroz
  { name: 'Massa Esparguete', unit: 'kg', category: 'Massas', basePrice: 1.19, barcode: '5601234000066' },
  { name: 'Massa Penne', unit: 'kg', category: 'Massas', basePrice: 1.25 },
  { name: 'Arroz Agulha', unit: 'kg', category: 'Arroz', basePrice: 1.39, barcode: '5601234000073' },
  // Congelados
  { name: 'Ervilhas Congeladas', unit: 'kg', category: 'Congelados', basePrice: 1.65 },
  { name: 'Batata Palha', unit: 'kg', category: 'Congelados', basePrice: 1.85 },
  // Bebidas
  { name: 'Água', unit: 'L', category: 'Bebidas', basePrice: 0.35 },
  { name: 'Sumo de Laranja', unit: 'L', category: 'Bebidas', basePrice: 1.79 },
  { name: 'Café', unit: 'un', category: 'Bebidas', basePrice: 0.08 },
  // Condimentos
  { name: 'Azeite', unit: 'L', category: 'Condimentos', basePrice: 5.99 },
  { name: 'Sal', unit: 'kg', category: 'Condimentos', basePrice: 0.55 },
  { name: 'Alho', unit: 'un', category: 'Condimentos', basePrice: 0.12 },
  { name: 'Molho de Soja', unit: 'L', category: 'Condimentos', basePrice: 2.49 },
  // Padaria
  { name: 'Pão', unit: 'un', category: 'Padaria', basePrice: 0.35 },
]

interface RecipeSeed {
  name: string
  description: string
  mealType: string
  timeMinutes: number
  calories: number
  isPremium?: boolean
  steps: string[]
  ingredients: { name: string; quantity: number; unit: string }[]
}

const RECIPES: RecipeSeed[] = [
  {
    name: 'Frango Grelhado com Arroz e Brócolos',
    description: 'Clássico equilibrado: frango grelhado com arroz solto e brócolos no vapor.',
    mealType: 'almoco',
    timeMinutes: 25,
    calories: 620,
    steps: [
      'Tempere o frango com sal, pimenta e um fio de azeite.',
      'Grelhe o frango 6-8 min de cada lado em fogo médio.',
      'Coza o arroz em água com sal (12 min).',
      'Coza os brócolos a vapor 5 min e sirva.',
    ],
    ingredients: [
      { name: 'Peito de Frango', quantity: 0.2, unit: 'kg' },
      { name: 'Arroz Agulha', quantity: 0.12, unit: 'kg' },
      { name: 'Brócolos', quantity: 0.15, unit: 'kg' },
      { name: 'Azeite', quantity: 0.01, unit: 'L' },
    ],
  },
  {
    name: 'Omelete de Legumes',
    description: 'Omelete fofa com tomate, cebola e queijo — perfeita para começar o dia.',
    mealType: 'pequeno-almoco',
    timeMinutes: 15,
    calories: 380,
    steps: [
      'Bata os ovos com sal e pimenta.',
      'Salteie a cebola e o tomate picados em azeite.',
      'Junte os ovos batidos e cozinhe em fogo baixo.',
      'Adicione o queijo e dobre a omelete.',
    ],
    ingredients: [
      { name: 'Ovos', quantity: 3, unit: 'un' },
      { name: 'Tomate', quantity: 0.08, unit: 'kg' },
      { name: 'Cebola', quantity: 0.05, unit: 'kg' },
      { name: 'Queijo', quantity: 0.03, unit: 'kg' },
      { name: 'Azeite', quantity: 0.01, unit: 'L' },
    ],
  },
  {
    name: 'Pasta Mediterrânica',
    description: 'Esparguete com molho fresco de tomate, alho e manjericão.',
    mealType: 'jantar',
    timeMinutes: 20,
    calories: 540,
    steps: [
      'Coza a massa em água com sal (10 min).',
      'Refogue alho e cebola em azeite.',
      'Junte o tomate picado e cozinhe 8 min.',
      'Misture a massa e finalize com queijo ralado.',
    ],
    ingredients: [
      { name: 'Massa Esparguete', quantity: 0.12, unit: 'kg' },
      { name: 'Tomate', quantity: 0.15, unit: 'kg' },
      { name: 'Alho', quantity: 1, unit: 'un' },
      { name: 'Cebola', quantity: 0.05, unit: 'kg' },
      { name: 'Azeite', quantity: 0.015, unit: 'L' },
      { name: 'Queijo', quantity: 0.02, unit: 'kg' },
    ],
  },
  {
    name: 'Salada Proteica',
    description: 'Salada fresca com atum, ovo cozido e legumes crocantes.',
    mealType: 'almoco',
    timeMinutes: 15,
    calories: 420,
    steps: [
      'Coza os ovos 10 min e corte em gomos.',
      'Lave e rasgue a alface, corte o tomate e a cenoura.',
      'Escorra o atum e misture tudo.',
      'Tempere com azeite, sal e limão.',
    ],
    ingredients: [
      { name: 'Atum (lata)', quantity: 1, unit: 'un' },
      { name: 'Ovos', quantity: 2, unit: 'un' },
      { name: 'Alface', quantity: 0.1, unit: 'un' },
      { name: 'Tomate', quantity: 0.1, unit: 'kg' },
      { name: 'Cenoura', quantity: 0.05, unit: 'kg' },
      { name: 'Azeite', quantity: 0.01, unit: 'L' },
    ],
  },
  {
    name: 'Atum à Portuguesa',
    description: 'Atum com batata, cebola e pimento à moda tradicional.',
    mealType: 'jantar',
    timeMinutes: 30,
    calories: 560,
    steps: [
      'Corte a batata em rodelas e frite ligeiramente.',
      'Refogue cebola e pimento em azeite.',
      'Junte o atum escorrido e o tomate.',
      'Cozinhe 10 min e sirva com a batata.',
    ],
    ingredients: [
      { name: 'Atum (lata)', quantity: 2, unit: 'un' },
      { name: 'Batata Palha', quantity: 0.2, unit: 'kg' },
      { name: 'Cebola', quantity: 0.05, unit: 'kg' },
      { name: 'Pimento', quantity: 0.05, unit: 'kg' },
      { name: 'Tomate', quantity: 0.1, unit: 'kg' },
      { name: 'Azeite', quantity: 0.015, unit: 'L' },
    ],
  },
  {
    name: 'Frango Mediterrânico',
    description: 'Frango salteado com tomate, cebola e ervas mediterrânicas.',
    mealType: 'almoco',
    timeMinutes: 20,
    calories: 645,
    steps: [
      'Corte o frango em tiras e tempere.',
      'Salteie o frango em azeite 8 min.',
      'Junte cebola e tomate picados.',
      'Cozinhe 6 min e sirva com arroz.',
    ],
    ingredients: [
      { name: 'Peito de Frango', quantity: 0.2, unit: 'kg' },
      { name: 'Arroz Agulha', quantity: 0.12, unit: 'kg' },
      { name: 'Tomate', quantity: 0.15, unit: 'kg' },
      { name: 'Cebola', quantity: 0.05, unit: 'kg' },
      { name: 'Azeite', quantity: 0.01, unit: 'L' },
    ],
  },
  {
    name: 'Sopa de Legumes com Salada',
    description: 'Sopa reconfortante de legumes seguida de uma salada leve.',
    mealType: 'jantar',
    timeMinutes: 35,
    calories: 320,
    steps: [
      'Corte cenoura, cebola e batata em cubos.',
      'Coza em água com sal 25 min e triture.',
      'Prepare a salada com alface e tomate.',
      'Sirva a sopa com um fio de azeite.',
    ],
    ingredients: [
      { name: 'Cenoura', quantity: 0.1, unit: 'kg' },
      { name: 'Cebola', quantity: 0.05, unit: 'kg' },
      { name: 'Batata Palha', quantity: 0.15, unit: 'kg' },
      { name: 'Alface', quantity: 0.05, unit: 'un' },
      { name: 'Tomate', quantity: 0.05, unit: 'kg' },
      { name: 'Azeite', quantity: 0.005, unit: 'L' },
    ],
  },
  {
    name: 'Bowl de Salmão e Legumes',
    description: 'Salmão grelhado com legumes salteados — premium e nutritivo.',
    mealType: 'jantar',
    timeMinutes: 25,
    calories: 580,
    isPremium: true,
    steps: [
      'Tempere o salmão com sal e limão.',
      'Grelhe o salmão 4 min de cada lado.',
      'Salteie a courgette e a cenoura.',
      'Monte o bowl e regue com azeite.',
    ],
    ingredients: [
      { name: 'Salmão', quantity: 0.18, unit: 'kg' },
      { name: 'Courgette', quantity: 0.12, unit: 'kg' },
      { name: 'Cenoura', quantity: 0.08, unit: 'kg' },
      { name: 'Arroz Agulha', quantity: 0.1, unit: 'kg' },
      { name: 'Azeite', quantity: 0.01, unit: 'L' },
    ],
  },
]

// Stock demo (~20 produtos, como nos wireframes)
const DEMO_PANTRY: { name: string; quantity: number; min: number; days: number | null; location: string }[] = [
  { name: 'Peito de Frango', quantity: 2.0, min: 0.5, days: 3, location: 'Frigorífico' },
  { name: 'Ovos', quantity: 24, min: 12, days: 12, location: 'Frigorífico' },
  { name: 'Brócolos', quantity: 0.6, min: 0.3, days: 2, location: 'Frigorífico' },
  { name: 'Tomate', quantity: 0.5, min: 0.5, days: 4, location: 'Frigorífico' },
  { name: 'Leite', quantity: 1, min: 2, days: 5, location: 'Frigorífico' },
  { name: 'Iogurte', quantity: 6, min: 4, days: 8, location: 'Frigorífico' },
  { name: 'Queijo', quantity: 0.25, min: 0.2, days: 15, location: 'Frigorífico' },
  { name: 'Alface', quantity: 1, min: 1, days: 3, location: 'Frigorífico' },
  { name: 'Cenoura', quantity: 0.8, min: 0.3, days: 9, location: 'Despensa' },
  { name: 'Cebola', quantity: 1.5, min: 0.5, days: 20, location: 'Despensa' },
  { name: 'Alho', quantity: 3, min: 1, days: 30, location: 'Despensa' },
  { name: 'Batata Palha', quantity: 2.5, min: 1, days: 25, location: 'Despensa' },
  { name: 'Arroz Agulha', quantity: 1.0, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Massa Esparguete', quantity: 0.5, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Atum (lata)', quantity: 4, min: 2, days: null, location: 'Despensa' },
  { name: 'Azeite', quantity: 0.4, min: 0.3, days: null, location: 'Despensa' },
  { name: 'Maçã', quantity: 1.2, min: 0.5, days: 10, location: 'Fruitaria' },
  { name: 'Banana', quantity: 0.9, min: 0.5, days: 2, location: 'Fruitaria' },
  { name: 'Laranja', quantity: 1.5, min: 0.5, days: 7, location: 'Fruitaria' },
  { name: 'Pão', quantity: 2, min: 2, days: 1, location: 'Padaria' },
  { name: 'Sal', quantity: 0.8, min: 0.2, days: null, location: 'Despensa' },
  { name: 'Molho de Soja', quantity: 0.2, min: 0.1, days: null, location: 'Despensa' },
]

// Hábitos semanais aprendidos (para logs de consumo dos últimos 30 dias)
const HABITS: { name: string; perWeek: number; unit: string }[] = [
  { name: 'Ovos', perWeek: 22, unit: 'un' },
  { name: 'Leite', perWeek: 8, unit: 'L' },
  { name: 'Peito de Frango', perWeek: 3.5, unit: 'kg' },
  { name: 'Tomate', perWeek: 2.0, unit: 'kg' },
  { name: 'Arroz Agulha', perWeek: 1.2, unit: 'kg' },
  { name: 'Brócolos', perWeek: 0.8, unit: 'kg' },
  { name: 'Banana', perWeek: 1.5, unit: 'kg' },
  { name: 'Maçã', perWeek: 1.2, unit: 'kg' },
  { name: 'Pão', perWeek: 7, unit: 'un' },
  { name: 'Iogurte', perWeek: 8, unit: 'un' },
  { name: 'Cenoura', perWeek: 0.7, unit: 'kg' },
  { name: 'Cebola', perWeek: 0.6, unit: 'kg' },
  { name: 'Café', perWeek: 35, unit: 'un' },
]

async function main() {
  console.log('A semear dados MercaTool...')

  // 1. Categorias
  const catMap = new Map<string, string>()
  for (const c of CATEGORIES) {
    const cat = await db.category.upsert({
      where: { name: c.name },
      update: { icon: c.icon },
      create: { name: c.name, icon: c.icon },
    })
    catMap.set(c.name, cat.id)
  }

  // 2. Ingredientes
  const ingMap = new Map<string, { id: string; unit: string; basePrice: number; category: string }>()
  for (const ing of INGREDIENTS) {
    const created = await db.ingredient.upsert({
      where: { name: ing.name },
      update: { unit: ing.unit, categoryId: catMap.get(ing.category) ?? null, barcode: ing.barcode ?? null },
      create: {
        name: ing.name,
        unit: ing.unit,
        categoryId: catMap.get(ing.category) ?? null,
        barcode: ing.barcode ?? null,
      },
    })
    ingMap.set(ing.name, { id: created.id, unit: ing.unit, basePrice: ing.basePrice ?? 1, category: ing.category })
  }

  // 3. Supermercados (FASE 2.3: metadata de carrinho completa)
  const marketMap = new Map<string, string>()
  for (const m of MARKETS) {
    const sup = await db.supermarket.upsert({
      where: { name: m.name },
      update: {
        slug: m.slug,
        website: m.website,
        color: m.color,
        hasApi: m.hasApi,
        integrationPending: m.integrationPending,
        deliveryFee: m.deliveryFee,
        minOrderValue: m.minOrderValue,
        distanceKm: m.distanceKm,
      },
      create: {
        name: m.name,
        slug: m.slug,
        website: m.website,
        color: m.color,
        hasApi: m.hasApi,
        integrationPending: m.integrationPending,
        deliveryFee: m.deliveryFee,
        minOrderValue: m.minOrderValue,
        distanceKm: m.distanceKm,
      },
    })
    marketMap.set(m.name, sup.id)
  }

  // 4. Preços (determinísticos: fator de mercado + variação ±10% por produto/mercado + detalhe em cache)
  for (const [ingName, info] of ingMap) {
    for (const [mName, factor] of Object.entries(MARKET_FACTORS)) {
      const jitter = priceJitter(info.id, mName)
      const price = Math.round(info.basePrice * factor * jitter * 100) / 100
      const brand = BRAND_BY_MARKET[mName] ?? mName
      const packUnit = info.unit === 'un' ? 'un' : `1 ${info.unit}`
      const hasPromo = (info.id.length + mName.length) % 5 === 0
      const promoPrice = hasPromo ? Math.round(price * 0.85 * 100) / 100 : null
      await db.price.upsert({
        where: { ingredientId_supermarketId: { ingredientId: info.id, supermarketId: marketMap.get(mName)! } },
        update: {
          price,
          productName: `${brand} ${ingName}`,
          unit: packUnit,
          unitPrice: price,
          unitPriceBasis: info.unit,
          promotion: hasPromo ? PROMO_LABEL_BY_MARKET[mName] ?? null : null,
          promoPrice,
          source: 'cache',
          capturedAt: new Date(),
        },
        create: {
          ingredientId: info.id,
          supermarketId: marketMap.get(mName)!,
          price,
          productName: `${brand} ${ingName}`,
          unit: packUnit,
          unitPrice: price,
          unitPriceBasis: info.unit,
          promotion: hasPromo ? PROMO_LABEL_BY_MARKET[mName] ?? null : null,
          promoPrice,
          source: 'cache',
        },
      })
    }
  }

  // 5. Receitas
  const recipeMap = new Map<string, string>()
  for (const r of RECIPES) {
    const existing = await db.recipe.findFirst({ where: { name: r.name } })
    const recipe = existing
      ? await db.recipe.update({
          where: { id: existing.id },
          data: {
            description: r.description,
            mealType: r.mealType,
            timeMinutes: r.timeMinutes,
            calories: r.calories,
            steps: JSON.stringify(r.steps),
            isPremium: r.isPremium ?? false,
            source: 'sistema',
          },
        })
      : await db.recipe.create({
          data: {
            name: r.name,
            description: r.description,
            mealType: r.mealType,
            timeMinutes: r.timeMinutes,
            calories: r.calories,
            steps: JSON.stringify(r.steps),
            isPremium: r.isPremium ?? false,
            source: 'sistema',
          },
        })
    // limpar ingredientes antigos e recriar (quantidades para família de 4)
    await db.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } })
    for (const ri of r.ingredients) {
      const ing = ingMap.get(ri.name)
      if (ing) {
        await db.recipeIngredient.create({
          data: { recipeId: recipe.id, ingredientId: ing.id, quantity: Math.round(ri.quantity * 2 * 100) / 100, unit: ri.unit },
        })
      }
    }
    recipeMap.set(r.name, recipe.id)
  }

  // 6. Utilizador demo (premium) + agregado familiar + residentes
  const demoUser = await db.user.upsert({
    where: { email: 'demo@mercatool.pt' },
    update: { plan: 'premium', name: 'Daniel' },
    create: { email: 'demo@mercatool.pt', name: 'Daniel', plan: 'premium' },
  })

  const household = await db.household.upsert({
    where: { userId: demoUser.id },
    update: { name: 'Família do Daniel', composition: 'casal+filhos', objective: 'Poupar dinheiro' },
    create: {
      userId: demoUser.id,
      name: 'Família do Daniel',
      composition: 'casal+filhos',
      objective: 'Poupar dinheiro',
    },
  })

  const existingResidents = await db.resident.count({ where: { householdId: household.id } })
  if (existingResidents === 0) {
    await db.resident.createMany({
      data: [
        {
          householdId: household.id,
          name: 'Daniel',
          age: 42,
          height: 175,
          weight: 82,
          preferences: JSON.stringify(['Portuguesa', 'Mediterrânica']),
          restrictions: JSON.stringify([]),
          allergies: JSON.stringify(['Marisco']),
          bannedFoods: JSON.stringify(['Coentros']),
          objective: 'Poupar dinheiro',
        },
        {
          householdId: household.id,
          name: 'Ana',
          age: 39,
          height: 165,
          weight: 60,
          preferences: JSON.stringify(['Mediterrânica', 'Italiana']),
          restrictions: JSON.stringify(['Sem lactose']),
          allergies: JSON.stringify([]),
          bannedFoods: JSON.stringify([]),
          objective: 'Comer saudável',
        },
        {
          householdId: household.id,
          name: 'Martim',
          age: 12,
          height: 152,
          weight: 45,
          preferences: JSON.stringify(['Italiana']),
          restrictions: JSON.stringify([]),
          allergies: JSON.stringify(['Amendoim']),
          bannedFoods: JSON.stringify(['Pimento']),
          objective: 'Ganhar massa muscular',
        },
        {
          householdId: household.id,
          name: 'Sofia',
          age: 8,
          height: 128,
          weight: 28,
          preferences: JSON.stringify(['Portuguesa']),
          restrictions: JSON.stringify([]),
          allergies: JSON.stringify([]),
          bannedFoods: JSON.stringify(['Marisco']),
          objective: 'Comer saudável',
        },
      ],
    })
  }

  // 7. Stock demo (meio da semana — parte já consumida) — recriado a cada execução do seed
  await db.pantryItem.deleteMany({ where: { householdId: household.id } })
  for (const p of DEMO_PANTRY) {
    const ing = ingMap.get(p.name)
    if (!ing) continue
    await db.pantryItem.create({
      data: {
        householdId: household.id,
        ingredientId: ing.id,
        quantity: Math.round(p.quantity * 0.5 * 100) / 100,
        unit: ing.unit,
        minQuantity: p.min,
        expirationDate: p.days === null ? null : daysFromNow(p.days),
        location: p.location,
      },
    })
  }

  // 8. Plano de refeições de hoje (se não existir)
  const today = startOfToday()
  const existingPlan = await db.mealPlan.findFirst({
    where: { householdId: household.id, date: today },
  })
  if (!existingPlan) {
    const plan = await db.mealPlan.create({ data: { householdId: household.id, date: today } })
    const meals: [string, string][] = [
      ['pequeno-almoco', 'Omelete de Legumes'],
      ['almoco', 'Frango Grelhado com Arroz e Brócolos'],
      ['jantar', 'Atum à Portuguesa'],
    ]
    for (const [mealType, recipeName] of meals) {
      const recipeId = recipeMap.get(recipeName)
      if (recipeId) {
        await db.meal.create({ data: { mealPlanId: plan.id, recipeId, mealType, status: 'pendente' } })
      }
    }
  }

  // 9. Lista de compras demo (mercado definido: Mercadona — FASE 2.3)
  const existingList = await db.shoppingList.findFirst({
    where: { householdId: household.id, status: 'ativa' },
  })
  if (!existingList) {
    const list = await db.shoppingList.create({
      data: { householdId: household.id, status: 'ativa', marketId: marketMap.get('Mercadona')! },
    })
    const items: [string, number, string][] = [
      ['Ovos', 12, 'Stock abaixo do mínimo'],
      ['Leite', 2, 'Semana seguinte'],
      ['Tomate', 1, 'Plano de refeições'],
    ]
    for (const [name, qty, reason] of items) {
      const ing = ingMap.get(name)
      if (ing) {
        await db.shoppingItem.create({
          data: { listId: list.id, ingredientId: ing.id, quantity: qty, unit: ing.unit, reason },
        })
      }
    }
  }

  // 9b. FASE 2.3: planos de refeição da semana ISO completa (segunda a domingo)
  const isoMonday = (() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    const day = d.getDay()
    d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day))
    return d
  })()
  for (let day = 0; day < 7; day++) {
    const date = new Date(isoMonday)
    date.setDate(date.getDate() + day)
    const exists = await db.mealPlan.findFirst({ where: { householdId: household.id, date } })
    if (exists) continue
    const plan = await db.mealPlan.create({ data: { householdId: household.id, date } })
    const meals: [string, number][] = [
      ['pequeno-almoco', (day * 3) % RECIPES.length],
      ['almoco', (day * 3 + 1) % RECIPES.length],
      ['jantar', (day * 3 + 2) % RECIPES.length],
    ]
    for (const [mealType, recipeIndex] of meals) {
      const recipeId = recipeMap.get(RECIPES[recipeIndex].name)
      if (recipeId) {
        await db.meal.create({ data: { mealPlanId: plan.id, recipeId, mealType, status: 'pendente' } })
      }
    }
  }

  // 9c. FASE 2.3: limpar listas semanais antigas para regeneração com a semana completa
  await db.shoppingList.deleteMany({
    where: { householdId: household.id, weekNumber: { not: null } },
  })

  // 10. Logs de consumo dos últimos 30 dias (aprendizagem IA)
  const existingLogs = await db.consumptionLog.count({ where: { householdId: household.id } })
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
      date.setHours(13, 0, 0, 0)
      for (const h of HABITS) {
        const ing = ingMap.get(h.name)
        if (!ing) continue
        const dailyQty = (h.perWeek / 7) * (0.8 + ((day * 13 + h.name.length) % 9) / 10)
        logs.push({
          householdId: household.id,
          ingredientName: h.name,
          category: ing.category,
          quantity: Math.round(dailyQty * 100) / 100,
          unit: h.unit,
          type: day % 9 === 0 ? 'desperdicio' : 'consumo',
          createdAt: date,
        })
      }
    }
    await db.consumptionLog.createMany({ data: logs })
  }

  // 11. FASE 2.3: preferências do agregado demo (mercado principal + popups)
  const continenteId = marketMap.get('Continente')!
  await db.userPreferences.upsert({
    where: { householdId: household.id },
    update: { preferredMarketId: continenteId },
    create: { householdId: household.id, preferredMarketId: continenteId },
  })

  // 12. FASE 2.3: ligações demo aos mercados
  for (const c of CONNECTION_SEEDS) {
    const supId = marketMap.get(c.market)
    if (!supId) continue
    await db.marketConnection.upsert({
      where: { householdId_supermarketId: { householdId: household.id, supermarketId: supId } },
      update: { email: c.email || null, status: c.status, connectedAt: c.status === 'ligado' ? new Date() : null },
      create: {
        householdId: household.id,
        supermarketId: supId,
        email: c.email || null,
        status: c.status,
        connectedAt: c.status === 'ligado' ? new Date() : null,
      },
    })
  }

  // 13. FASE 2.3: histórico mensal de poupança (6 meses)
  const nowDate = new Date()
  for (const s of SAVINGS_SEEDS) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - s.monthsBack, 1)
    const year = d.getFullYear()
    const month = d.getMonth() + 1
    const bestId = marketMap.get(s.best) ?? null
    await db.savingsRecord.upsert({
      where: { householdId_year_month: { householdId: household.id, year, month } },
      update: {
        totalSpent: s.spent,
        totalSaved: s.saved,
        bestMarketId: bestId,
        maxDiffProduct: s.maxDiffProduct,
        maxDiffValue: s.maxDiffValue,
        avgEconomyPct: s.avgPct,
      },
      create: {
        householdId: household.id,
        year,
        month,
        totalSpent: s.spent,
        totalSaved: s.saved,
        bestMarketId: bestId,
        maxDiffProduct: s.maxDiffProduct,
        maxDiffValue: s.maxDiffValue,
        avgEconomyPct: s.avgPct,
      },
    })
  }

  // 13b. Secção 1: marcas no catálogo + Histórico de Compras demo (6 meses) +
  //       PriceHistory (série temporal de preços para inflação por produto)
  const BRAND_SEEDS: [string, string][] = [
    ['Leite', 'Mimosa'],
    ['Café', 'Delta'],
    ['Arroz Agulha', 'Cigala'],
    ['Azeite', 'Gallo'],
    ['Massa Espaguete', 'Milaneze'],
    ['Iogurte', 'Danone'],
    ['Bolachas', 'Cuétara'],
    ['Compota', 'Herda dos Abrunhos'],
  ]
  for (const [name, brand] of BRAND_SEEDS) {
    await db.ingredient.updateMany({ where: { name }, data: { brand } })
  }

  await db.purchase.deleteMany({ where: { householdId: household.id } })
  const PURCHASE_SEEDS: { daysBack: number; market: string; items: [string, number][] }[] = [
    { daysBack: 172, market: 'Continente', items: [['Leite', 6], ['Ovos', 12], ['Arroz Agulha', 1], ['Massa Espaguete', 2], ['Bolachas', 2]] },
    { daysBack: 151, market: 'Pingo Doce', items: [['Leite', 6], ['Café', 30], ['Azeite', 1], ['Iogurte', 8]] },
    { daysBack: 128, market: 'Mercadona', items: [['Leite', 6], ['Ovos', 12], ['Frango', 1.5], ['Tomate', 1]] },
    { daysBack: 104, market: 'Continente', items: [['Leite', 6], ['Arroz Agulha', 1], ['Massa Espaguete', 2], ['Compota', 1]] },
    { daysBack: 88, market: 'Auchan', items: [['Leite', 6], ['Café', 30], ['Ovos', 12], ['Azeite', 1]] },
    { daysBack: 67, market: 'Pingo Doce', items: [['Leite', 6], ['Iogurte', 8], ['Frango', 1.5], ['Bolachas', 2]] },
    { daysBack: 51, market: 'Continente', items: [['Leite', 6], ['Ovos', 12], ['Arroz Agulha', 1], ['Massa Espaguete', 2]] },
    { daysBack: 34, market: 'Mercadona', items: [['Leite', 6], ['Café', 30], ['Tomate', 1], ['Compota', 1]] },
    { daysBack: 18, market: 'Pingo Doce', items: [['Leite', 6], ['Iogurte', 8], ['Frango', 1.5], ['Ovos', 12]] },
    { daysBack: 6, market: 'Continente', items: [['Leite', 6], ['Café', 30], ['Azeite', 1], ['Massa Espaguete', 2], ['Ovos', 12]] },
  ]
  for (const seed of PURCHASE_SEEDS) {
    const marketId = marketMap.get(seed.market)
    if (!marketId) continue
    const factor = MARKET_FACTORS[seed.market] ?? 1
    let total = 0
    const lines: {
      ingredientId: string
      name: string
      brand: string | null
      quantity: number
      unit: string
      unitPrice: number
      lineTotal: number
    }[] = []
    for (const [name, qty] of seed.items) {
      const ing = ingMap.get(name)
      if (!ing) continue
      const brand = BRAND_SEEDS.find(([n]) => n === name)?.[1] ?? BRAND_BY_MARKET[seed.market] ?? null
      // preço pago: base × fator do mercado com leve variação por compra (tendência de subida)
      const trendFactor = 1 + (172 - seed.daysBack) / 172 * 0.09
      const unitPrice = Math.round(ing.basePrice * factor * trendFactor * (0.96 + ((seed.daysBack + name.length) % 9) / 100) * 100) / 100
      const lineTotal = Math.round(unitPrice * qty * 100) / 100
      total += lineTotal
      lines.push({ ingredientId: ing.id, name, brand, quantity: qty, unit: ing.unit, unitPrice, lineTotal })
    }
    const purchasedAt = new Date()
    purchasedAt.setDate(purchasedAt.getDate() - seed.daysBack)
    await db.purchase.create({
      data: {
        householdId: household.id,
        marketId,
        storeName: seed.market,
        source: 'lista',
        purchasedAt,
        total: Math.round(total * 100) / 100,
        items: { create: lines },
      },
    })
  }

  // Série temporal de preços: 6 snapshots mensais × 3 mercados para produtos-chave
  // (tendências mistas: azeite e café em subida, leite e arroz em descida)
  await db.priceHistory.deleteMany({})
  const PRICE_TREND_SEEDS: { name: string; monthlyTrend: number }[] = [
    { name: 'Azeite', monthlyTrend: 0.035 },
    { name: 'Café', monthlyTrend: 0.025 },
    { name: 'Leite', monthlyTrend: -0.012 },
    { name: 'Arroz Agulha', monthlyTrend: -0.008 },
    { name: 'Massa Espaguete', monthlyTrend: 0.015 },
    { name: 'Ovos', monthlyTrend: 0.02 },
    { name: 'Frango', monthlyTrend: 0.01 },
    { name: 'Iogurte', monthlyTrend: -0.005 },
  ]
  const HISTORY_MARKETS = ['Continente', 'Pingo Doce', 'Auchan']
  for (const trend of PRICE_TREND_SEEDS) {
    const ing = ingMap.get(trend.name)
    if (!ing) continue
    for (let monthBack = 5; monthBack >= 0; monthBack--) {
      const capturedAt = new Date()
      capturedAt.setMonth(capturedAt.getMonth() - monthBack, 15)
      for (const mName of HISTORY_MARKETS) {
        const marketId = marketMap.get(mName)
        if (!marketId) continue
        const factor = MARKET_FACTORS[mName] ?? 1
        const price = Math.round(ing.basePrice * factor * (1 + trend.monthlyTrend * (5 - monthBack)) * 100) / 100
        await db.priceHistory.create({
          data: { ingredientId: ing.id, supermarketId: marketId, price, capturedAt },
        })
      }
    }
  }

  // 14. Utilizador free de exemplo (para demo do plano free)
  const freeUser = await db.user.upsert({
    where: { email: 'maria@mercatool.pt' },
    update: {},
    create: { email: 'maria@mercatool.pt', name: 'Maria Silva', plan: 'free' },
  })
  const freeHhExists = await db.household.findUnique({ where: { userId: freeUser.id } })
  if (!freeHhExists) {
    await db.household.create({ data: { userId: freeUser.id, name: 'Casa da Maria', composition: 'sozinho', objective: 'Reduzir desperdício' } })
  }

  // 15. RBAC: roles, permissions e associações (documento "RBAC e Segurança")
  const RBAC_PERMISSIONS: { code: string; description: string }[] = [
    { code: 'dashboard:view', description: 'Ver dashboard' },
    { code: 'inventory:manage', description: 'Gerir inventário e stock' },
    { code: 'comparator:basic', description: 'Comparador de preços (plano free)' },
    { code: 'comparator:full', description: 'Comparador completo (8 mercados + Compra Ótima)' },
    { code: 'ai:limited', description: 'Receitas IA com limite mensal' },
    { code: 'ai:unlimited', description: 'Receitas IA ilimitadas' },
    { code: 'marketplace:sell', description: 'Publicar produtos no marketplace' },
    { code: 'content:publish', description: 'Publicar masterclasses e artigos' },
    { code: 'creator:recipes', description: 'Acesso a receitas de chefs e influencers renomados' },
    { code: 'admin:access', description: 'Acesso ao painel administrativo' },
  ]
  const RBAC_ROLES: { name: string; description: string; permissions: string[] }[] = [
    { name: 'admin', description: 'Acesso total ao sistema (painel administrativo)', permissions: RBAC_PERMISSIONS.map((p) => p.code) },
    { name: 'utilizador', description: 'Utilizador familiar padrão (Free)', permissions: ['dashboard:view', 'inventory:manage', 'comparator:basic', 'ai:limited'] },
    { name: 'standard', description: 'Subscrição Standard (antigo Premium) — comparador completo, Compra Ótima, IA ilimitada', permissions: ['dashboard:view', 'inventory:manage', 'comparator:full', 'ai:unlimited'] },
    { name: 'premium', description: 'Subscrição Premium — Standard + receitas de chefs e influencers renomados', permissions: ['dashboard:view', 'inventory:manage', 'comparator:full', 'ai:unlimited', 'creator:recipes'] },
    { name: 'criador', description: 'Criador de conteúdo — Creator Economy (chefs/influencers)', permissions: ['dashboard:view', 'marketplace:sell', 'content:publish'] },
  ]
  for (const p of RBAC_PERMISSIONS) {
    await db.permission.upsert({ where: { code: p.code }, update: { description: p.description }, create: p })
  }
  const permMap = new Map<string, string>()
  for (const p of RBAC_PERMISSIONS) {
    permMap.set(p.code, (await db.permission.findUnique({ where: { code: p.code } }))!.id)
  }
  for (const r of RBAC_ROLES) {
    const role = await db.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: { name: r.name, description: r.description },
    })
    for (const code of r.permissions) {
      const permissionId = permMap.get(code)!
      await db.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      })
    }
  }

  // Atribuir papéis aos utilizadores demo (idempotente)
  const demoAccount = await db.user.upsert({
    where: { email: 'demo@mercatool.pt' },
    update: {},
    create: { email: 'demo@mercatool.pt', name: 'Daniel', plan: 'premium' },
  })
  const roleByName = new Map<string, string>()
  for (const r of RBAC_ROLES) roleByName.set(r.name, (await db.role.findUnique({ where: { name: r.name } }))!.id)
  const roleAssignments: { userId: string; role: string }[] = [
    { userId: demoAccount.id, role: 'premium' },
    { userId: freeUser.id, role: 'utilizador' },
  ]
  for (const ra of roleAssignments) {
    const roleId = roleByName.get(ra.role)!
    await db.userRole.upsert({
      where: { userId_roleId: { userId: ra.userId, roleId } },
      update: {},
      create: { userId: ra.userId, roleId },
    })
  }

  // 16. Creator Economy: criador demo + masterclasses + artigos (documento "Creator Economy")
  const creator = await db.creator.upsert({
    where: { userId: demoAccount.id },
    update: { handle: 'danielgourmet', displayName: 'Daniel Cozinheiro' },
    create: {
      userId: demoAccount.id,
      handle: 'danielgourmet',
      displayName: 'Daniel Cozinheiro',
      bio: 'Chef caseiro português — receitas mediterrânicas com o que há na despensa.',
      verified: true,
      rating: 4.8,
    },
  })
  const masterclassSeeds = [
    { title: 'Azeites Portugueses: do Sabor ao Prato', durationMin: 45, level: 'iniciado', description: 'Como escolher, provar e cozinhar com azeite virgem extra.' },
    { title: 'Refeições de Semana em 30 Minutos', durationMin: 60, level: 'intermedio', description: 'Batch cooking inteligente para a semana inteira.' },
  ]
  for (const m of masterclassSeeds) {
    const exists = await db.masterclass.findFirst({ where: { creatorId: creator.id, title: m.title } })
    if (!exists) {
      await db.masterclass.create({ data: { ...m, creatorId: creator.id, isPremium: true, publishedAt: new Date() } })
    }
  }
  const articleSeeds = [
    { slug: 'poupar-no-supermercado-em-portugal-2025', title: 'Como poupar no supermercado em Portugal', summary: 'Estratégias práticas de comparação de preços entre mercados.', tags: JSON.stringify(['poupança', 'supermercados']) },
    { slug: 'desperdicio-zero-na-cozinha', title: 'Desperdício zero na cozinha', summary: 'Técnicas para usar sobras e reduzir desperdício alimentar.', tags: JSON.stringify(['desperdício', 'sustentabilidade']) },
  ]
  for (const a of articleSeeds) {
    await db.blogArticle.upsert({
      where: { slug: a.slug },
      update: { title: a.title, summary: a.summary, tags: a.tags, creatorId: creator.id, publishedAt: new Date() },
      create: { ...a, creatorId: creator.id, content: a.summary ?? '', publishedAt: new Date() },
    })
  }

  // 17. Marketplace: produtos do criador + encomenda demo (documento "Marketplace")
  const productSeeds = [
    { title: 'Kit Temperos Mediterrânicos', description: '6 temperos essenciais para receitas portuguesas.', price: 19.9, stock: 40 },
    { title: 'Ebook: 50 Receitas de Despensa', description: 'Receitas 100% com ingredientes de supermercado.', price: 9.9, stock: 999 },
    { title: 'Azeite Virgem Extra 750ml (Seleção do Chef)', description: 'Azeite do Alentejo selecionado pelo criador.', price: 12.5, stock: 25 },
  ]
  const productMap = new Map<string, string>()
  for (const p of productSeeds) {
    let prod = await db.product.findFirst({ where: { creatorId: creator.id, title: p.title, deletedAt: null } })
    if (!prod) prod = await db.product.create({ data: { ...p, creatorId: creator.id } })
    productMap.set(p.title, prod.id)
  }
  const orderExists = await db.order.findFirst({ where: { userId: freeUser.id } })
  if (!orderExists) {
    await db.order.create({
      data: {
        userId: freeUser.id,
        status: 'entregue',
        subtotal: 29.8,
        shipping: 0,
        total: 29.8,
        items: {
          create: [
            { productId: productMap.get('Kit Temperos Mediterrânicos'), name: 'Kit Temperos Mediterrânicos', unitPrice: 19.9, quantity: 1, lineTotal: 19.9 },
            { productId: productMap.get('Ebook: 50 Receitas de Despensa'), name: 'Ebook: 50 Receitas de Despensa', unitPrice: 9.9, quantity: 1, lineTotal: 9.9 },
          ],
        },
      },
    })
  }

  // 18. Embeddings (IA Gourmet) — exemplo com vetor simulado (pgvector em produção)
  const firstRecipe = await db.recipe.findFirst({ orderBy: { createdAt: 'asc' } })
  if (firstRecipe) {
    const vector = Array.from({ length: 8 }, (_, i) => Math.round(Math.sin(firstRecipe.name.length * (i + 1)) * 100) / 100)
    await db.embedding.upsert({
      where: { entityType_entityId_model: { entityType: 'recipe', entityId: firstRecipe.id, model: 'text-embedding-3-small' } },
      update: {},
      create: { entityType: 'recipe', entityId: firstRecipe.id, vector: JSON.stringify(vector) },
    })
  }

  // 19. RBAC funcional: conta admin (menu Admin), utilizadores por tier,
  //     Creator Economy com chefs/influencers renomados + receitas exclusivas Premium
  //     e Event Tracking (eventos de produto para analytics).
  const adminUser = await db.user.upsert({
    where: { email: 'admin@mercatool.pt' },
    update: { role: 'admin', password: hashPassword('admin2024'), plan: 'standard', name: 'Admin MercaTool' },
    create: {
      email: 'admin@mercatool.pt',
      name: 'Admin MercaTool',
      plan: 'standard',
      role: 'admin',
      password: hashPassword('admin2024'),
    },
  })
  const adminHh = await db.household.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: { userId: adminUser.id, name: 'Equipa MercaTool AI', composition: 'sozinho', objective: 'Organizar compras' },
  })
  const adminResident = await db.resident.findFirst({ where: { householdId: adminHh.id } })
  if (!adminResident) {
    await db.resident.create({ data: { householdId: adminHh.id, name: 'Admin', age: 35, preferences: '[]', restrictions: '[]', allergies: '[]', bannedFoods: '[]' } })
  }

  // Utilizador Standard (antigo premium) com dados para analíticos
  const joaoUser = await db.user.upsert({
    where: { email: 'joao@mercatool.pt' },
    update: { plan: 'standard' },
    create: { email: 'joao@mercatool.pt', name: 'João Ferreira', plan: 'standard' },
  })
  const joaoHh = await db.household.upsert({
    where: { userId: joaoUser.id },
    update: {},
    create: { userId: joaoUser.id, name: 'Casa do João', composition: 'casal', objective: 'Poupar dinheiro' },
  })
  const joaoResident = await db.resident.findFirst({ where: { householdId: joaoHh.id } })
  if (!joaoResident) {
    await db.resident.createMany({
      data: [
        { householdId: joaoHh.id, name: 'João', age: 34, preferences: JSON.stringify(['Portuguesa']), restrictions: JSON.stringify([]), allergies: JSON.stringify([]), bannedFoods: JSON.stringify([]), objective: 'Poupar dinheiro' },
        { householdId: joaoHh.id, name: 'Inês', age: 31, preferences: JSON.stringify(['Italiana']), restrictions: JSON.stringify(['Vegetariano']), allergies: JSON.stringify([]), bannedFoods: JSON.stringify([]), objective: 'Comer saudável' },
      ],
    })
  }
  const joaoPantryCount = await db.pantryItem.count({ where: { householdId: joaoHh.id } })
  if (joaoPantryCount === 0) {
    const joaoPantry: [string, number][] = [
      ['Leite', 2], ['Pão', 4], ['Ovos', 12], ['Arroz Agulha', 1], ['Café', 20], ['Banana', 1],
    ]
    for (const [name, qty] of joaoPantry) {
      const ing = ingMap.get(name)
      if (!ing) continue
      await db.pantryItem.create({
        data: { householdId: joaoHh.id, ingredientId: ing.id, quantity: qty, unit: ing.unit, minQuantity: Math.max(1, Math.round(qty * 0.3)), location: 'Despensa' },
      })
    }
  }
  const joaoList = await db.shoppingList.findFirst({ where: { householdId: joaoHh.id, status: 'ativa' } })
  if (!joaoList) {
    const jl = await db.shoppingList.create({ data: { householdId: joaoHh.id, status: 'ativa', marketId: marketMap.get('Continente')! } })
    for (const name of ['Leite', 'Pão', 'Tomate']) {
      const ing = ingMap.get(name)
      if (ing) await db.shoppingItem.create({ data: { listId: jl.id, ingredientId: ing.id, quantity: 2, unit: ing.unit, reason: 'Stock abaixo do mínimo' } })
    }
  }

  // Maria (Free) — stock e lista com mercado definido para a inteligência de mercado
  const mariaHh = await db.household.findUnique({ where: { userId: freeUser.id } })
  if (mariaHh) {
    const mariaPantryCount = await db.pantryItem.count({ where: { householdId: mariaHh.id } })
    if (mariaPantryCount === 0) {
      for (const name of ['Leite', 'Maçã', 'Iogurte']) {
        const ing = ingMap.get(name)
        if (ing) {
          await db.pantryItem.create({
            data: { householdId: mariaHh.id, ingredientId: ing.id, quantity: 2, unit: ing.unit, minQuantity: 1, location: 'Frigorífico' },
          })
        }
      }
    }
    const mariaList = await db.shoppingList.findFirst({ where: { householdId: mariaHh.id, status: 'ativa' } })
    if (!mariaList) {
      const ml = await db.shoppingList.create({ data: { householdId: mariaHh.id, status: 'ativa', marketId: marketMap.get('Pingo Doce')! } })
      for (const name of ['Leite', 'Alface']) {
        const ing = ingMap.get(name)
        if (ing) await db.shoppingItem.create({ data: { listId: ml.id, ingredientId: ing.id, quantity: 1, unit: ing.unit, reason: 'Semana seguinte' } })
      }
    }
  }

  // Atribuir papéis RBAC aos novos utilizadores (idempotente)
  const extraRoleAssignments: { userId: string; role: string }[] = [
    { userId: adminUser.id, role: 'admin' },
    { userId: joaoUser.id, role: 'standard' },
  ]
  for (const ra of extraRoleAssignments) {
    const roleId = roleByName.get(ra.role)
    if (!roleId) continue
    await db.userRole.upsert({
      where: { userId_roleId: { userId: ra.userId, roleId } },
      update: {},
      create: { userId: ra.userId, roleId },
    })
  }

  // Chefs e influencers renomados (Creator Economy) — conteúdo exclusivo Premium
  interface ChefSeed {
    email: string
    handle: string
    displayName: string
    bio: string
    rating: number
    recipes: {
      name: string
      description: string
      mealType: string
      timeMinutes: number
      calories: number
      steps: string[]
      ingredients: { name: string; quantity: number; unit: string }[]
    }[]
  }
  const chefSeeds: ChefSeed[] = [
    {
      email: 'chef.hugo@mercatool.pt',
      handle: 'chefhugoalmeida',
      displayName: 'Chef Hugo Almeida',
      bio: 'Chef executivo com 15 anos em Lisboa. Receitas gourmet simples com produtos de supermercado.',
      rating: 4.9,
      recipes: [
        {
          name: 'Salmão Selado ao Azeite do Chef Hugo',
          description: 'Salmão selado com crosta de alho e courgette na mandolina — técnica de restaurante em 20 minutos.',
          mealType: 'jantar',
          timeMinutes: 20,
          calories: 540,
          steps: [
            'Seque o salmão e tempere com sal 10 min antes.',
            'Sele o salmão em azeite quente 3 min de cada lado.',
            'Junte alho laminado e colheres de azeite em temperatura baixa (beurre noisette).',
            'Salteie a courgette fininha no mesmo azeite.',
            'Sirva com fio de azeite cru e flor de sal.',
          ],
          ingredients: [
            { name: 'Salmão', quantity: 0.36, unit: 'kg' },
            { name: 'Courgette', quantity: 0.25, unit: 'kg' },
            { name: 'Alho', quantity: 2, unit: 'un' },
            { name: 'Azeite', quantity: 0.03, unit: 'L' },
            { name: 'Sal', quantity: 0.005, unit: 'kg' },
          ],
        },
        {
          name: 'Penne Cremosa do Chef Hugo',
          description: 'Penne com molho de tomate e queijo finalizado com manteiga — o clássico italiano que nunca falha.',
          mealType: 'almoco',
          timeMinutes: 25,
          calories: 620,
          steps: [
            'Coza o penne al dente em água com sal.',
            'Prepare um molho com tomate, alho e azeite.',
            'Junte a massa ao molho com um pouco de água de cozedura.',
            'Finalize com manteiga e queijo ralado fora do fogo.',
          ],
          ingredients: [
            { name: 'Massa Penne', quantity: 0.4, unit: 'kg' },
            { name: 'Tomate', quantity: 0.4, unit: 'kg' },
            { name: 'Alho', quantity: 2, unit: 'un' },
            { name: 'Queijo', quantity: 0.08, unit: 'kg' },
            { name: 'Manteiga', quantity: 0.02, unit: 'kg' },
            { name: 'Azeite', quantity: 0.02, unit: 'L' },
          ],
        },
      ],
    },
    {
      email: 'rita.fit@mercatool.pt',
      handle: 'ritafit',
      displayName: 'Rita Costa — Fit',
      bio: 'Influencer de nutrição desportiva. Receitas proteicas rápidas para treinar e recuperar.',
      rating: 4.7,
      recipes: [
        {
          name: 'Bowl Proteico da Rita',
          description: 'Bowl pós-treino com frango, arroz e brócolos — 45g de proteína e pronto em 15 minutos.',
          mealType: 'almoco',
          timeMinutes: 15,
          calories: 560,
          steps: [
            'Grelhe o frango cortado em cubos 8 min.',
            'Coza o arroz e os brócolos a vapor.',
            'Monte o bowl e tempere com azeite e alho.',
            'Adicione o ovo cozido por cima.',
          ],
          ingredients: [
            { name: 'Peito de Frango', quantity: 0.3, unit: 'kg' },
            { name: 'Arroz Agulha', quantity: 0.15, unit: 'kg' },
            { name: 'Brócolos', quantity: 0.2, unit: 'kg' },
            { name: 'Ovos', quantity: 2, unit: 'un' },
            { name: 'Azeite', quantity: 0.01, unit: 'L' },
          ],
        },
        {
          name: 'Panquecas Fit de Banana e Ovos',
          description: 'Panquecas de 2 ingredientes, sem farinha — o pequeno-almoço favorito das seguidoras da Rita.',
          mealType: 'pequeno-almoco',
          timeMinutes: 10,
          calories: 320,
          steps: [
            'Esmague as bananas e misture com os ovos.',
            'Cozinhe colheradas em frigideira antiaderente 2 min de cada lado.',
            'Sirva com iogurte por cima.',
          ],
          ingredients: [
            { name: 'Banana', quantity: 0.3, unit: 'kg' },
            { name: 'Ovos', quantity: 3, unit: 'un' },
            { name: 'Iogurte', quantity: 2, unit: 'un' },
          ],
        },
      ],
    },
  ]

  for (const chef of chefSeeds) {
    const chefUser = await db.user.upsert({
      where: { email: chef.email },
      update: { plan: 'premium', role: 'user' },
      create: { email: chef.email, name: chef.displayName, plan: 'premium' },
    })
    const chefCreator = await db.creator.upsert({
      where: { userId: chefUser.id },
      update: { handle: chef.handle, displayName: chef.displayName, bio: chef.bio, verified: true, rating: chef.rating },
      create: {
        userId: chefUser.id,
        handle: chef.handle,
        displayName: chef.displayName,
        bio: chef.bio,
        verified: true,
        rating: chef.rating,
      },
    })
    for (const r of chef.recipes) {
      const existing = await db.recipe.findFirst({ where: { name: r.name } })
      const recipe = existing
        ? await db.recipe.update({
            where: { id: existing.id },
            data: {
              description: r.description,
              mealType: r.mealType,
              timeMinutes: r.timeMinutes,
              calories: r.calories,
              steps: JSON.stringify(r.steps),
              isPremium: true,
              source: 'creator',
              creatorId: chefCreator.id,
              deletedAt: null,
            },
          })
        : await db.recipe.create({
            data: {
              name: r.name,
              description: r.description,
              mealType: r.mealType,
              timeMinutes: r.timeMinutes,
              calories: r.calories,
              steps: JSON.stringify(r.steps),
              isPremium: true,
              source: 'creator',
              creatorId: chefCreator.id,
            },
          })
      await db.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } })
      for (const ri of r.ingredients) {
        const ing = ingMap.get(ri.name)
        if (ing) {
          await db.recipeIngredient.create({
            data: { recipeId: recipe.id, ingredientId: ing.id, quantity: ri.quantity, unit: ri.unit },
          })
        }
      }
    }
  }

  // Event Tracking (módulo Events) — dados para os analíticos do admin
  const eventExists = await db.event.count()
  if (eventExists === 0) {
    const hoursAgo = (h: number): Date => new Date(Date.now() - h * 3600_000)
    await db.event.createMany({
      data: [
        { userId: demoUser.id, type: 'login', detail: 'google', createdAt: hoursAgo(3) },
        { userId: demoUser.id, type: 'compare', detail: '8 mercados', createdAt: hoursAgo(2) },
        { userId: demoUser.id, type: 'optimal', detail: 'economia €5,84', createdAt: hoursAgo(2) },
        { userId: demoUser.id, type: 'recipe_view', detail: 'Frango Grelhado com Arroz e Brócolos', createdAt: hoursAgo(1) },
        { userId: demoUser.id, type: 'chef_recipe_view', detail: 'Penne Cremosa do Chef Hugo', createdAt: hoursAgo(1) },
        { userId: joaoUser.id, type: 'login', detail: 'email', createdAt: hoursAgo(6) },
        { userId: joaoUser.id, type: 'compare', detail: 'cesto semanal', createdAt: hoursAgo(5) },
        { userId: joaoUser.id, type: 'list_generated', detail: 'Casa do João', createdAt: hoursAgo(5) },
        { userId: freeUser.id, type: 'login', detail: 'email', createdAt: hoursAgo(9) },
        { userId: freeUser.id, type: 'meal_completed', detail: 'Omelete de Legumes', createdAt: hoursAgo(8) },
        { userId: adminUser.id, type: 'admin_access', detail: '/api/admin/analytics', createdAt: hoursAgo(26) },
        { userId: adminUser.id, type: 'login', detail: 'email', createdAt: hoursAgo(26) },
        { userId: joaoUser.id, type: 'plan_change', detail: 'standard', createdAt: hoursAgo(30) },
        { userId: demoUser.id, type: 'list_generated', detail: 'Semana 47', createdAt: hoursAgo(50) },
      ],
    })
  }

  const counts = {
    ingredientes: await db.ingredient.count(),
    receitas: await db.recipe.count(),
    precos: await db.price.count(),
    supermercados: await db.supermarket.count(),
    utilizadores: await db.user.count(),
    ligacoes: await db.marketConnection.count(),
    poupanca: await db.savingsRecord.count(),
  }
  console.log('Seed concluído:', counts)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
