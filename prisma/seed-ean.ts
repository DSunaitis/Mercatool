// ============================================================================
// Seed da Base de Dados EAN Portugal — produtos alimentares de supermercados
// portugueses (GS1 PT: prefixo 560) para alimentar o catálogo de códigos
// de barras do MercaTool.
//
// Execução:  bun prisma/seed-ean.ts
// Idempotente: upsert por EAN (pode correr várias vezes sem duplicar).
//
// Notas:
// - Os EAN são gerados com dígito de controlo GS1 válido (módulo 10) a partir
//   de uma sequência interna MercaTool (5601234xxxxxx) — a estrutura é idêntica
//   à de qualquer produto PT; o catálogo cresce por admin, utilizadores
//   (digitalização → registo) e Open Food Facts.
// - Cada entrada sugere categoria, unidade, conteúdo da embalagem e local de
//   arrumação (Frigorífico / Congelador / Despensa / Fruitaria / Padaria).
// - Ondes existe produto equivalente no catálogo de ingredientes, o vínculo
//   ingredientId é preenchido para a digitalização devolver o produto pronto.
// ============================================================================
import { PrismaClient } from '@prisma/client'
import { normalizeText } from '../src/lib/ai'

const db = new PrismaClient()

// Calcula o dígito de controlo EAN-13 (módulo 10 GS1)
function ean13(base12: string): string {
  const digits = base12.replace(/\D/g, '').padEnd(12, '0').slice(0, 12)
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3)
  return digits + String((10 - (sum % 10)) % 10)
}

interface SeedProduct {
  name: string
  brand?: string
  category?: string
  unit?: string
  quantity?: number
  location?: string
}

// Catálogo inicial — produtos comuns nos supermercados portugueses
// (Continente, Pingo Doce, Auchan, Mercadona, Lidl, Intermarché...)
const PRODUCTS: SeedProduct[] = [
  // ---------- Laticínios ----------
  { name: 'Leite Meio Gordo Mimosa 1L', brand: 'Mimosa', category: 'Laticínios', unit: 'l', quantity: 1, location: 'Frigorífico' },
  { name: 'Leite Magro Mimosa 1L', brand: 'Mimosa', category: 'Laticínios', unit: 'l', quantity: 1, location: 'Frigorífico' },
  { name: 'Leite Meio Gordo Aguirre 1L', brand: 'Aguirre', category: 'Laticínios', unit: 'l', quantity: 1, location: 'Frigorífico' },
  { name: 'Leite Meio Gordo Milbona 1L', brand: 'Milbona', category: 'Laticínios', unit: 'l', quantity: 1, location: 'Frigorífico' },
  { name: 'Iogurte Natural Mimosa 4x125g', brand: 'Mimosa', category: 'Laticínios', unit: 'emb', quantity: 4, location: 'Frigorífico' },
  { name: 'Iogurte Morango Mimosa 4x120g', brand: 'Mimosa', category: 'Laticínios', unit: 'emb', quantity: 4, location: 'Frigorífico' },
  { name: 'Queijo Flamengo Fatiado Vigor 150g', brand: 'Vigor', category: 'Laticínios', unit: 'kg', quantity: 0.15, location: 'Frigorífico' },
  { name: 'Queijo Ralado Mozzarella Vigor 125g', brand: 'Vigor', category: 'Laticínios', unit: 'kg', quantity: 0.125, location: 'Frigorífico' },
  { name: 'Manteiga com Sal Mimosa 250g', brand: 'Mimosa', category: 'Laticínios', unit: 'kg', quantity: 0.25, location: 'Frigorífico' },
  { name: 'Natas para Bater Mimosa 200ml', brand: 'Mimosa', category: 'Laticínios', unit: 'ml', quantity: 200, location: 'Frigorífico' },
  { name: 'Natas de Leite Light Continente 250ml', brand: 'Continente', category: 'Laticínios', unit: 'ml', quantity: 250, location: 'Frigorífico' },
  { name: 'Requeijão Cremoso Saloio 250g', brand: 'Saloio', category: 'Laticínios', unit: 'kg', quantity: 0.25, location: 'Frigorífico' },

  // ---------- Bebidas ----------
  { name: 'Água Mineral Natural Luso 1.5L', brand: 'Luso', category: 'Bebidas', unit: 'l', quantity: 1.5, location: 'Despensa' },
  { name: 'Água Mineral Natural Vitalis 1.5L', brand: 'Vitalis', category: 'Bebidas', unit: 'l', quantity: 1.5, location: 'Despensa' },
  { name: 'Néctar Compal Maçã 1L', brand: 'Compal', category: 'Bebidas', unit: 'l', quantity: 1, location: 'Despensa' },
  { name: 'Néctar Compal Pêssego 1L', brand: 'Compal', category: 'Bebidas', unit: 'l', quantity: 1, location: 'Despensa' },
  { name: 'Sumol Laranja 330ml', brand: 'Sumol', category: 'Bebidas', unit: 'ml', quantity: 330, location: 'Despensa' },
  { name: 'Coca-Cola Lata 330ml', brand: 'Coca-Cola', category: 'Bebidas', unit: 'ml', quantity: 330, location: 'Despensa' },
  { name: 'Cerveja Sagres Lata 330ml', brand: 'Sagres', category: 'Bebidas', unit: 'ml', quantity: 330, location: 'Despensa' },
  { name: 'Café Torrado Moído Delta Clássico 250g', brand: 'Delta', category: 'Bebidas', unit: 'g', quantity: 250, location: 'Despensa' },
  { name: 'Café Torrado Moído Nicola 250g', brand: 'Nicola', category: 'Bebidas', unit: 'g', quantity: 250, location: 'Despensa' },
  { name: 'Café Torrado Moído Sical 250g', brand: 'Sical', category: 'Bebidas', unit: 'g', quantity: 250, location: 'Despensa' },
  { name: 'Cápsulas Delta Q Qool 10un', brand: 'Delta Q', category: 'Bebidas', unit: 'emb', quantity: 10, location: 'Despensa' },

  // ---------- Condimentos ----------
  { name: 'Azeite Extra Virgem Gallo 1L', brand: 'Gallo', category: 'Condimentos', unit: 'l', quantity: 1, location: 'Despensa' },
  { name: 'Azeite Oliveira da Serra 1L', brand: 'Oliveira da Serra', category: 'Condimentos', unit: 'l', quantity: 1, location: 'Despensa' },
  { name: 'Óleo de Girassol Liza 1L', brand: 'Liza', category: 'Condimentos', unit: 'l', quantity: 1, location: 'Despensa' },
  { name: 'Sal Marinho Dominó 1kg', brand: 'Dominó', category: 'Condimentos', unit: 'kg', quantity: 1, location: 'Despensa' },
  { name: 'Molho Béchamel Gallo', brand: 'Gallo', category: 'Condimentos', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Ketchup Heinz 570g', brand: 'Heinz', category: 'Condimentos', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Maionese Hellmann\u2019s 420g', brand: 'Hellmann\u2019s', category: 'Condimentos', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Tomate Frito Compal 400g', brand: 'Compal', category: 'Condimentos', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Farinha de Trigo Espiga 1kg', brand: 'Espiga', category: 'Condimentos', unit: 'kg', quantity: 1, location: 'Despensa' },
  { name: 'Açúcar Branco Sidul 1kg', brand: 'Sidul', category: 'Condimentos', unit: 'kg', quantity: 1, location: 'Despensa' },

  // ---------- Massas / Arroz ----------
  { name: 'Esparguete Milaneza 500g', brand: 'Milaneza', category: 'Massas', unit: 'g', quantity: 500, location: 'Despensa' },
  { name: 'Massa Penne Milaneza 500g', brand: 'Milaneza', category: 'Massas', unit: 'g', quantity: 500, location: 'Despensa' },
  { name: 'Massa Lasanha Milaneza 500g', brand: 'Milaneza', category: 'Massas', unit: 'g', quantity: 500, location: 'Despensa' },
  { name: 'Macarrão Continente 500g', brand: 'Continente', category: 'Massas', unit: 'g', quantity: 500, location: 'Despensa' },
  { name: 'Arroz Carolino Milaneza 1kg', brand: 'Milaneza', category: 'Arroz', unit: 'kg', quantity: 1, location: 'Despensa' },
  { name: 'Arroz Agulha Cigaló 1kg', brand: 'Cigaló', category: 'Arroz', unit: 'kg', quantity: 1, location: 'Despensa' },

  // ---------- Proteínas / Conservas ----------
  { name: 'Atum em Água Bom Petisco 120g', brand: 'Bom Petisco', category: 'Proteínas', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Atum em Óleo Ram 120g', brand: 'Ram', category: 'Proteínas', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Sardinha em Azeite Ram 120g', brand: 'Ram', category: 'Proteínas', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Ovos Classe M 6un', brand: null, category: 'Proteínas', unit: 'emb', quantity: 6, location: 'Frigorífico' },
  { name: 'Peito de Frango Fatiado Continente 150g', brand: 'Continente', category: 'Proteínas', unit: 'kg', quantity: 0.15, location: 'Frigorífico' },
  { name: 'Presunto Curado Fatiado 100g', brand: null, category: 'Proteínas', unit: 'kg', quantity: 0.1, location: 'Frigorífico' },
  { name: 'Salsichas Frankfurt Bernardo 4un', brand: 'Bernardo', category: 'Proteínas', unit: 'emb', quantity: 4, location: 'Frigorífico' },

  // ---------- Congelados ----------
  { name: 'Ervilhas Finas Iglo 750g', brand: 'Iglo', category: 'Congelados', unit: 'kg', quantity: 0.75, location: 'Congelador' },
  { name: 'Legumes Mix Congelados Continente 750g', brand: 'Continente', category: 'Congelados', unit: 'kg', quantity: 0.75, location: 'Congelador' },
  { name: 'Batata Pré-Frita McCain 750g', brand: 'McCain', category: 'Congelados', unit: 'kg', quantity: 0.75, location: 'Congelador' },

  // ---------- Padaria ----------
  { name: 'Pão de Forma Bimbo Extra Molle 450g', brand: 'Bimbo', category: 'Padaria', unit: 'emb', quantity: 1, location: 'Padaria' },
  { name: 'Bolacha Maria Cuétara 400g', brand: 'Cuétara', category: 'Padaria', unit: 'emb', quantity: 1, location: 'Despensa' },

  // ---------- Vegetais / Frutas embaladas ----------
  { name: 'Milho Doce Continente 300g', brand: 'Continente', category: 'Vegetais', unit: 'emb', quantity: 1, location: 'Despensa' },
  { name: 'Tomate Pelado Compal 800g', brand: 'Compal', category: 'Vegetais', unit: 'emb', quantity: 1, location: 'Despensa' },
]

// Barcodes legados (seed.ts) que devem ficar mapeados a EAN válidos da base
const LEGACY_LINKS: { legacyBarcode: string; productName: string }[] = [
  { legacyBarcode: '5601234000059', productName: 'Leite Meio Gordo Mimosa 1L' }, // Leite
  { legacyBarcode: '5601234000028', productName: 'Ovos Classe M 6un' }, // Ovos
  { legacyBarcode: '5601234000066', productName: 'Esparguete Milaneza 500g' }, // Massa Esparguete
  { legacyBarcode: '5601234000073', productName: 'Arroz Carolino Milaneza 1kg' }, // Arroz Agulha
  { legacyBarcode: '5601234000035', productName: 'Atum em Óleo Ram 120g' }, // Atum (lata)
  { legacyBarcode: '5601234000011', productName: 'Peito de Frango Fatiado Continente 150g' }, // Peito de Frango
  { legacyBarcode: '5601234000042', productName: 'Tomate Pelado Compal 800g' }, // Tomate
]

async function main() {
  console.log('=== Seed Base EAN Portugal ===')

  // Carrega categorias e ingredientes existentes para vínculos
  const [categories, ingredients] = await Promise.all([
    db.category.findMany(),
    db.ingredient.findMany({ where: { deletedAt: null } }),
  ])
  const categoryByName = new Map(categories.map((c) => [normalizeText(c.name), c.id]))

  // Similaridade simples por palavras (para vincular ao catálogo de ingredientes)
  function linkIngredient(name: string): string | null {
    const na = normalizeText(name)
    let best: { id: string; score: number } | null = null
    for (const ing of ingredients) {
      const nb = normalizeText(ing.name)
      const ta = new Set(na.split(/\s+/).filter((w) => w.length > 2))
      const tb = new Set(nb.split(/\s+/).filter((w) => w.length > 2))
      if (ta.size === 0 || tb.size === 0) continue
      let inter = 0
      for (const w of ta) if (tb.has(w)) inter++
      const score = inter / Math.min(ta.size, tb.size)
      if (score > (best?.score ?? 0)) best = { id: ing.id, score }
    }
    return best && best.score >= 0.5 ? best.id : null
  }

  let i = 0
  const eanByProductName = new Map<string, string>()
  for (const p of PRODUCTS) {
    i++
    const ean = ean13(`5601234${String(i).padStart(5, '0')}`)
    eanByProductName.set(p.name, ean)

    const ingredientId = linkIngredient(p.name)
    const categoryId = p.category ? categoryByName.get(normalizeText(p.category)) ?? null : null

    await db.eanProduct.upsert({
      where: { ean },
      update: {
        name: p.name,
        brand: p.brand ?? null,
        category: p.category ?? null,
        unit: p.unit ?? 'un',
        quantity: p.quantity ?? 1,
        location: p.location ?? null,
        verified: true,
        ingredientId,
      },
      create: {
        ean,
        name: p.name,
        brand: p.brand ?? null,
        category: p.category ?? null,
        unit: p.unit ?? 'un',
        quantity: p.quantity ?? 1,
        location: p.location ?? null,
        country: 'PT',
        source: 'seed',
        verified: true,
        ingredientId,
      },
    })
    console.log(`  ${ean}  ${p.name}${ingredientId ? '  → catálogo' : ''}${categoryId ? '' : '  (categoria: n/a)'}`)
  }

  // Atualiza os barcodes legados dos ingredientes para EAN válidos da base
  // (o valor antigo passa a estar na base EAN ligado ao produto curado)
  for (const legacy of LEGACY_LINKS) {
    const ean = eanByProductName.get(legacy.productName)
    if (!ean) continue
    const ing = await db.ingredient.findFirst({ where: { barcode: legacy.legacyBarcode, deletedAt: null } })
    if (!ing) continue
    await db.ingredient.update({ where: { id: ing.id }, data: { barcode: ean } })
    await db.eanProduct.updateMany({
      where: { ean },
      data: { ingredientId: ing.id },
    })
    console.log(`  legado ${legacy.legacyBarcode} → ${ean} (${ing.name})`)
  }

  const total = await db.eanProduct.count()
  console.log(`\nBase EAN alimentada: ${total} produtos PT.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
