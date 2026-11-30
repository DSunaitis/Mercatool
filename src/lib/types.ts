// Tipos partilhados MercaTool AI (contratos API <-> frontend)
// Modelo de acesso: apenas roles — 'user' (comum, registado) e 'admin'.

export type View =
  | 'dashboard'
  | 'inventory'
  | 'meals'
  | 'shopping'
  | 'comparator'
  | 'stats'
  | 'intelligence'
  | 'assistant'
  | 'settings'
  | 'admin'

export type UserRole = 'user' | 'admin'

export interface UserDTO {
  id: string
  email: string
  name: string | null
  /** Papel na plataforma: apenas 'admin' vê o menu administrativo */
  role: UserRole
  /** URL do avatar (ex.: foto do perfil Google) */
  image?: string | null
  /** Método de autenticação: email | google */
  provider?: string
}

export interface ResidentDTO {
  id: string
  name: string
  age: number | null
  height: number | null
  weight: number | null
  preferences: string[]
  restrictions: string[]
  allergies: string[]
  bannedFoods: string[]
  objective?: string | null
}

export interface HouseholdDTO {
  id: string
  name: string
  composition: string
  objective?: string | null
  residents: ResidentDTO[]
}

export interface IngredientDTO {
  id: string
  name: string
  unit: string
  barcode?: string | null
  category: { id: string; name: string; icon: string } | null
}

export interface PantryItemDTO {
  id: string
  quantity: number
  unit: string
  minQuantity: number
  expirationDate: string | null
  location: string
  ingredient: IngredientDTO
}

export interface RecipeIngredientDTO {
  id: string
  quantity: number
  unit: string
  ingredient: { id: string; name: string; unit: string }
}

export interface RecipeDTO {
  id: string
  name: string
  description?: string | null
  steps: string[]
  mealType: string
  timeMinutes: number
  calories: number
  isPremium: boolean
  source: string
  /** Autor criador (influencer/chef) — presente em receitas source='creator' */
  creatorName?: string | null
  creatorHandle?: string | null
  creatorVerified?: boolean
  /** true quando o plano do utilizador não dá acesso ao conteúdo do criador */
  locked?: boolean
  ingredients: RecipeIngredientDTO[]
}

export interface MealDTO {
  id: string
  mealType: string
  status: string
  recipe: RecipeDTO
  availability: number // % de ingredientes disponíveis no stock
}

export interface MealPlanDTO {
  id: string
  date: string
  meals: MealDTO[]
}

export interface ShoppingItemDTO {
  id: string
  quantity: number
  unit: string
  reason: string
  checked: boolean
  ingredient: IngredientDTO
  bestPrice: { supermarket: string; price: number } | null
  /** Preço médio de mercado (secção 8) */
  avgPrice: number | null
  /** Último preço pago nesta casa (histórico de compras) */
  lastPaidPrice: number | null
}

export interface ShoppingListDTO {
  id: string
  status: string
  createdAt: string
  items: ShoppingItemDTO[]
  /** Totalizador de preço + comparação top-3 mercados (null se lista vazia) */
  totals: ShoppingListTotalsDTO | null
  /** Total pela coluna "Preço Médio" */
  avgTotal: number
  /** Última compra real desta casa (comparação histórica, secção 8) */
  lastPurchaseTotal: number | null
  lastPurchaseDate: string | null
  lastPurchaseStore: string | null
}

// ---------- Totalizador da Lista de Compras + comparação top-3 mercados ----------
export interface ListMarketTotalDTO {
  marketId: string
  name: string
  slug: string | null
  color: string | null
  /** Total da lista inteira nesse mercado (itens com preço × quantidade) */
  total: number
  /** Artigos com preço conhecido neste mercado */
  covered: number
  /** Artigos sem preço neste mercado */
  missing: number
  /** % de cobertura da lista (0-100) */
  coveragePct: number
  /** Diferença de custo vs o mercado mais barato (0 para o melhor) */
  diffFromBest: number
  /** true no mercado com maior vantagem de preço para esta lista */
  best: boolean
}

export interface ShoppingListTotalsDTO {
  /** N.º de artigos na lista */
  itemCount: number
  /** Artigos com preço conhecido (em pelo menos um mercado) */
  pricedItems: number
  /** Total mínimo — soma dos melhores preços por artigo */
  bestTotal: number
  /** Total no mercado preferido do agregado (se definido) */
  preferredTotal: number | null
  preferredMarketName: string | null
  /** Top-3 mercados com maior vantagem de preço para esta lista */
  topMarkets: ListMarketTotalDTO[]
  /** Poupança do melhor mercado vs média dos top-3 */
  savingVsTop3Avg: number
}

export interface DashboardDTO {
  productCount: number
  expiringSoon: number
  nextShoppingDays: number
  savings: number
  mealsPlanned: number
  suggestion: RecipeDTO | null
  expiringItems: PantryItemDTO[]
  lowStock: PantryItemDTO[]
  meals: MealDTO[]
}

export interface PriceQuoteDTO {
  supermarketId: string
  supermarket: string
  price: number
  productName?: string | null
  promotion?: string | null
  promoPrice?: number | null
  unit?: string | null
  unitPrice?: number | null
  source?: string
  capturedAt?: string
}

export interface PriceComparisonDTO {
  ingredient: { id: string; name: string; unit: string }
  quotes: PriceQuoteDTO[]
  best: PriceQuoteDTO
  worst: PriceQuoteDTO
  saving: number
}

export interface BasketCompareDTO {
  supermarket: string
  total: number
  missing: number
}

export interface StatsDTO {
  monthlyConsumption: { category: string; total: number; unit: string; percent: number }[]
  wastePercent: number
  savings: number
  topProducts: { name: string; quantity: number; unit: string }[]
  weeklyHabits: { name: string; quantityPerWeek: number; unit: string; nextBuyDays: number }[]
}

export interface AdminStatsDTO {
  users: number
  regular: number
  admins: number
  recipes: number
  creatorRecipes: number
  products: number
  pricePoints: number
  apiRequests: number
  aiRequests: number
  topProducts: { name: string; count: number }[]
  topAiRecipes: { name: string; count: number }[]
  accuracy: number
  expiringTrend: { name: string; count: number }[]
}

// ---------- Admin: Inteligência de Mercado ----------
export interface MarketIntelRowDTO {
  marketId: string
  name: string
  slug: string | null
  color: string | null
  /** N.º de listas de compras que apontam a este mercado */
  listAppearances: number
  /** N.º de utilizadores ligados a este mercado (MarketConnection ligado) */
  connectedUsers: number
  /** N.º de produtos em que este mercado é o mais barato */
  bestPriceWins: number
  /** Índice de preço médio (100 = média da plataforma) */
  priceIndex: number
  /** % de produtos do catálogo com preço neste mercado */
  coverage: number
  avgBasket: number
}

export interface MarketIntelDTO {
  generatedAt: string
  totalLists: number
  markets: MarketIntelRowDTO[]
  topListedProducts: { name: string; count: number }[]
  insight: string
}

// ---------- Admin: Analíticos (produtos por user, roles, eventos) ----------
export interface AdminUserRowDTO {
  id: string
  name: string | null
  email: string
  role: UserRole
  provider: string
  createdAt: string
  householdName: string | null
  residents: number
  pantryItems: number
  listProducts: number
  consumptionLogs: number
}

export interface AdminEventRowDTO {
  id: string
  type: string
  detail: string | null
  createdAt: string
  userName: string | null
  userEmail: string | null
}

export interface AdminAnalyticsDTO {
  generatedAt: string
  users: AdminUserRowDTO[]
  roleDistribution: { role: UserRole; label: string; count: number }[]
  eventCounts: { type: string; label: string; count: number }[]
  events: AdminEventRowDTO[]
  eventsTotal: number
}

// ---------- Admin: Configurações do Portal e Inteligência ----------
export interface PortalSettingsDTO {
  siteName: string
  tagline: string
  banner: string
  expiringDays: number
  weeklyAutoList: boolean
  defaultHelpPopups: boolean
  aiAssistantEnabled: boolean
  aiInsightsEnabled: boolean
  aiRecipesEnabled: boolean
  predictionsEnabled: boolean
}

export interface UserManageRowDTO {
  id: string
  name: string | null
  email: string
  role: UserRole
}

export interface MarketManageRowDTO {
  id: string
  name: string
  slug: string | null
  color: string | null
  hasApi: boolean
  integrationPending: boolean
  deliveryFee: number
  minOrderValue: number
  distanceKm: number
}

export interface AdminSettingsPageDTO {
  settings: PortalSettingsDTO
  users: UserManageRowDTO[]
  markets: MarketManageRowDTO[]
}

// ---------- Receitas de Criadores (chefs e influencers) ----------
export interface CreatorProfileDTO {
  id: string
  handle: string
  displayName: string
  bio: string | null
  verified: boolean
  rating: number
  recipeCount: number
}

export interface CreatorsRecipesDTO {
  creators: CreatorProfileDTO[]
  recipes: RecipeDTO[]
}

export interface ChatMessageDTO {
  role: 'user' | 'assistant'
  content: string
}

// ---------- APIs de supermercados integrados (/api/supermarkets) ----------
export interface SupermarketDTO {
  slug: string
  name: string
  website: string | null
  color: string | null
  priceCount: number
  livePriceCount: number
  lastSyncAt: string | null
}

export interface SupermarketPriceRowDTO {
  ingredientId: string
  ingredient: string
  price: number
  productName: string | null
  unit: string | null
  unitPrice: number | null
  unitPriceBasis: string | null
  promotion: string | null
  promoPrice: number | null
  productUrl: string | null
  imageUrl: string | null
  source: string
  capturedAt: string
}

export interface SupermarketDetailDTO extends SupermarketDTO {
  prices: SupermarketPriceRowDTO[]
}

export interface SyncMarketResultDTO {
  slug: string
  name: string
  ok: boolean
  updated: number
  notFound: number
  cachedSkipped: number
  reason?: string
}

export interface SyncResponseDTO {
  syncedAt: string
  durationMs: number
  results: SyncMarketResultDTO[]
}

export interface CompareQuoteDTO {
  supermarket: string
  slug: string
  price: number
  promoPrice: number | null
  promotion: string | null
  productName: string | null
  unit: string | null
  unitPrice: number | null
  source: string
  capturedAt: string
}

export interface SupermarketCompareRowDTO {
  ingredient: string
  ingredientId: string | null
  quotes: CompareQuoteDTO[]
  best: { slug: string; supermarket: string; price: number } | null
  missing: string[]
}

export interface SupermarketCompareDTO {
  queriedAt: string
  ingredients: SupermarketCompareRowDTO[]
  basket: { slug: string; supermarket: string; total: number; matched: number; missing: number }[]
  cheapest: { slug: string; supermarket: string; total: number; matched: number; missing: number } | null
}

export interface OnboardingPayload {
  email: string
  name: string
  householdName: string
  composition: string
  objective: string
  residents: {
    name: string
    age?: number | null
    height?: number | null
    weight?: number | null
    preferences?: string[]
    restrictions?: string[]
    allergies?: string[]
    bannedFoods?: string[]
    objective?: string
  }[]
}

export interface ApiError {
  error: string
  code?: string
}

// ---------- Cartões de Fidelização (estrutura pronta — sincronização numa nova fase) ----------
export interface LoyaltyProgramDTO {
  program: string
  description: string
  benefits: string[]
}

export interface LoyaltyAccountDTO {
  status: string // registado | sincronizado | erro
  holderName: string | null
  cardNumber: string | null
  syncedAt: string | null
  updatedAt: string
}

export interface LoyaltyMarketDTO {
  marketId: string
  name: string
  slug: string | null
  color: string | null
  /** Programa de fidelização do mercado (null = sem cartão próprio) */
  program: LoyaltyProgramDTO | null
  /** Registo atual do utilizador neste programa */
  account: LoyaltyAccountDTO | null
  /** 'futura' = sincronização automática chega numa nova fase */
  integrationPhase: 'atual' | 'futura'
}

export interface LoyaltyPageDTO {
  /** true enquanto a sincronização automática não estiver ativa (nova fase) */
  syncPending: boolean
  markets: LoyaltyMarketDTO[]
}

// ---------- Fase 2: OCR de talões, foto de produto, código de barras ----------
export interface IngredientSuggestionDTO {
  id: string
  name: string
  unit: string
  category: { id: string; name: string; icon: string } | null
}

export interface ReceiptOcrItemDTO {
  key: number
  rawName: string
  ean: string | null // EAN validado (checksum GS1) lido na linha da fatura
  brand: string | null
  quantity: number
  unit: string
  price: number | null // total da linha
  unitPrice: number | null // preço unitário
  promotion: string | null // promoção aplicada (ex.: "2ª unidade 50%")
  ingredientId: string | null
  confidence: number
  /** camada de resolução: ean_base | ean_catalogo | nome_alta | nome_media | none */
  matchTier: string
  suggestions: IngredientSuggestionDTO[]
}

/** Auditoria de consistência da fatura interpretada (pipeline OCR) */
export interface OcrAuditDTO {
  sumLines: number | null
  declaredTotal: number | null
  diff: number | null
  balanced: boolean | null
  warnings: string[]
}

export interface ReceiptOcrDTO {
  /** registo da interpretação no histórico de faturas (ReceiptScan) */
  scanId: string | null
  store: string | null
  /** data da compra lida na fatura (ISO) */
  date: string | null
  total: number | null
  items: ReceiptOcrItemDTO[]
  audit: OcrAuditDTO | null
}

/** Histórico de faturas submetidas por imagem (ReceiptScan) */
export interface ReceiptScanDTO {
  id: string
  store: string | null
  purchasedAt: string | null
  total: number | null
  status: string // detetado | importado | descartado
  itemsCount: number
  createdAt: string
  purchaseId: string | null
}

// ---------- Secção 1: Captura Automática de Compras (histórico) ----------
export interface PurchaseImportItemDTO {
  ingredientId: string | null
  name: string
  brand?: string | null
  quantity: number
  unit?: string
  unitPrice?: number | null
  lineTotal?: number | null
  promotion?: string | null
  location?: string
  /** EAN lido na fatura — alimenta a aprendizagem da Base EAN Portugal */
  ean?: string | null
}

export interface PurchaseDTO {
  id: string
  storeName: string | null
  marketName: string | null
  total: number
  source: string
  purchasedAt: string
  items: PurchaseImportItemDTO[]
}

export interface ProductOcrDTO {
  name: string
  unit: string
  categoryId: string | null
  ingredientId: string | null
  confidence: number
  suggestions: IngredientSuggestionDTO[]
}

export interface BarcodeIngredientDTO {
  /** base = catálogo MercaTool; ean_pt = Base EAN Portugal; externa = Open Food Facts */
  source?: 'base' | 'ean_pt' | 'externa'
  ingredient: Omit<IngredientDTO, 'id'> & {
    id: string | null
    brand?: string | null
    /** quantidade parseada do produto externo (ex.: "6 x 1 L" → 6) */
    quantity?: number | null
    /** local de arrumação sugerido pela base EAN (Frigorífico, Despensa...) */
    location?: string | null
  }
}

// ---------- Fase 2: Previsão de Consumo (Premium) ----------
export interface RestockPredictionDTO {
  ingredientId: string | null
  ingredientName: string
  unit: string
  currentStock: number
  perWeek: number
  daysLeft: number
  restockDate: string
  suggestedQuantity: number
  level: 'urgente' | 'atencao' | 'ok'
}

export interface PredictionsDTO {
  status: 'ok' | 'insuficiente'
  daysOfHistory: number
  requiredDays: number
  predictions?: RestockPredictionDTO[]
  insight?: string | null
  /** Séries preditivas por horizonte (secção 13) */
  forecasts?: {
    consumo: { days: number; value: number }[]
    reposicao: { days: number; value: number }[]
    despesa: { days: number; value: number }[]
    desperdicio: { days: number; value: number }[]
  }
  /** Subidas de preço maiores (histórico real) */
  priceEvolution?: { name: string; firstPrice: number; lastPrice: number; deltaPct: number }[]
}

// ---------- FASE 2.3: Shopping Cart Inteligente Multi-Mercado ----------

export type HelpKey =
  | 'showMarketHelp'
  | 'showCartHelp'
  | 'showWeeklyListHelp'
  | 'showOptimalHelp'
  | 'showSavingsHelp'

export interface PreferencesDTO {
  preferredMarketId: string | null
  preferredMarketName: string | null
  showMarketHelp: boolean
  showCartHelp: boolean
  showWeeklyListHelp: boolean
  showOptimalHelp: boolean
  showSavingsHelp: boolean
}

export interface MarketMetaDTO {
  id: string
  name: string
  slug: string | null
  color: string | null
  website: string | null
  hasApi: boolean
  integrationPending: boolean
  deliveryFee: number
  minOrderValue: number
  distanceKm: number
  connectionStatus: string
  connectionEmail: string | null
  connectedAt: string | null
}

export interface CompareCellDTO {
  price: number
  promo: string | null
  source: string
}

export interface CompareRowDTO {
  ingredientId: string
  name: string
  unit: string
  quantity: number
  /** marketId → célula de preço (null = indisponível nesse mercado) */
  prices: Record<string, CompareCellDTO | null>
  bestMarketId: string | null
  bestPrice: number | null
  minPrice: number | null
  maxPrice: number | null
  diff: number
  lineTotal: number
}

export interface CompareRankingRowDTO {
  marketId: string
  name: string
  color: string | null
  total: number
  missing: number
  diffFromBest: number
  diffPct: number
}

export interface CriticalProductDTO {
  ingredientId: string
  name: string
  unit: string
  min: number
  max: number
  diff: number
  minMarket: string | null
  maxMarket: string | null
}

export interface CompareDTO {
  queriedAt: string
  markets: MarketMetaDTO[]
  rows: CompareRowDTO[]
  ranking: CompareRankingRowDTO[]
  mostExpensive: CriticalProductDTO | null
  cheapest: CriticalProductDTO | null
  biggestSpread: CriticalProductDTO | null
  suggestion: string
  basketTotal: number
}

export interface WeeklyItemDTO {
  id: string
  quantity: number
  unit: string
  reason: string
  checked: boolean
  ingredient: { id: string; name: string; unit: string }
  unitPrice: number | null
  lineTotal: number | null
  priceSource: 'mercado' | 'melhor' | 'nenhum'
  bestPrice: { supermarketId: string; supermarket: string; price: number } | null
}

export interface WeeklyListDTO {
  id: string
  weekNumber: number
  year: number
  marketId: string | null
  marketName: string | null
  items: WeeklyItemDTO[]
  estimatedTotal: number
  bestTotal: number
  missingCount: number
  itemCount: number
}

// Compra Ótima (motor de otimização multi-mercado)
export type OptimalMode = 'entrega' | 'recolha'

export interface OptimalGroupItemDTO {
  ingredientId: string
  name: string
  quantity: number
  unit: string
  unitPrice: number
  lineTotal: number
}

export interface OptimalGroupDTO {
  marketId: string
  marketName: string
  slug: string | null
  color: string | null
  items: OptimalGroupItemDTO[]
  subtotal: number
  fixedCost: number
  fixedLabel: string
  total: number
  meetsMinOrder: boolean
  minOrderValue: number
  distanceKm: number
}

export interface OptimalScenarioDTO {
  marketCount: number
  marketNames: string[]
  totalCost: number
}

export interface OptimalResultDTO {
  ok: boolean
  reason?: string
  mode: OptimalMode
  fuelPerKm: number
  groups: OptimalGroupDTO[]
  itemsCost: number
  fixedCostTotal: number
  totalCost: number
  assignedCount: number
  unassignedItems: string[]
  singleBest: { marketName: string; totalCost: number } | null
  preferredPlan: { marketName: string; totalCost: number } | null
  savingsVsSingleBest: number
  savingsVsPreferred: number
  suggestion: string
  scenarios: OptimalScenarioDTO[]
}

export interface CartItemPayload {
  ingredientId?: string
  name: string
  quantity: number
  unit: string
}

export interface CartResultDTO {
  mode: 'api' | 'manual'
  marketId: string
  marketName: string
  website: string | null
  cartUrl: string | null
  cartRef: string | null
  listText: string
  itemCount: number
  estimatedTotal: number
}

export interface SavingsMonthDTO {
  year: number
  month: number
  label: string
  totalSpent: number
  totalSaved: number
  bestMarket: string | null
  maxDiffProduct: string | null
  maxDiffValue: number | null
  avgEconomyPct: number
}

export interface SavingsDTO {
  current: SavingsMonthDTO | null
  history: SavingsMonthDTO[]
  savedYearTotal: number
  avgEconomy: number
  bestMarketOfMonth: string | null
}

export interface AiInsightDTO {
  text: string
  source: 'ia' | 'local'
}

// ---------- FASE 2.5: Consumer Intelligence Platform ----------

// Painel da Família (Configurações)
export interface ResidentInputDTO {
  name: string
  age?: number | null
  height?: number | null
  weight?: number | null
  objective?: string | null
  preferences?: string[]
  restrictions?: string[]
  allergies?: string[]
  bannedFoods?: string[]
}

export interface ProfileUpdateDTO {
  userId: string
  name?: string
}

export interface HouseholdUpdateDTO {
  householdId: string
  name?: string
  composition?: string
  objective?: string | null
}

export const HOUSEHOLD_COMPOSITIONS = [
  { id: 'sozinho', label: 'Vivo sozinho' },
  { id: 'casal', label: 'Casal' },
  { id: 'casal+filhos', label: 'Casal + Filhos' },
  { id: 'familia', label: 'Família' },
  { id: 'outro', label: 'Outro' },
] as const

export const HOUSEHOLD_OBJECTIVES = [
  'Poupar dinheiro',
  'Comer saudável',
  'Emagrecer',
  'Ganhar massa muscular',
  'Reduzir desperdício',
  'Organizar compras',
] as const

// Motor Consumer Intelligence (/api/intelligence)
export interface IntelligenceKpisDTO {
  monthlySpend: number
  monthlySavings: number
  savingsPct: number
  wastePercent: number
  trackedProducts: number
  pantryItems: number
  residents: number
  daysOfHistory: number
}

export interface SpendTrendPointDTO {
  label: string
  spent: number
  saved: number
  forecast: boolean
}

export interface CategoryShareDTO {
  category: string
  value: number
  quantity: number
  unit: string
  pct: number
}

export interface MarketIndexDTO {
  market: string
  slug: string | null
  color: string | null
  basketTotal: number
  coverage: number
  index: number
  isBest: boolean
}

export interface ElasticityDTO {
  name: string
  unit: string
  minPrice: number
  maxPrice: number
  spread: number
  monthlyQty: number
  monthlyPotential: number
  minMarket: string
  maxMarket: string
}

export interface WeeklyCycleDTO {
  day: string
  quantity: number
  spend: number
}

export interface RadarPointDTO {
  category: string
  share: number
}

export type InsightType = 'poupanca' | 'tendencia' | 'alerta' | 'oportunidade'

export interface StrategicInsightDTO {
  id: string
  type: InsightType
  title: string
  text: string
}

export interface IntelligenceDTO {
  generatedAt: string
  household: {
    name: string
    residents: number
    pantryItems: number
    daysOfHistory: number
  }
  kpis: IntelligenceKpisDTO
  spendTrend: SpendTrendPointDTO[]
  categoryShare: CategoryShareDTO[]
  marketIndex: MarketIndexDTO[]
  elasticity: ElasticityDTO[]
  weeklyCycle: WeeklyCycleDTO[]
  radar: RadarPointDTO[]
  insights: StrategicInsightDTO[]
}

// ============================================================================
// FASE 3.0 — Fundação do Ativo de Dados (Consumer + Food + Retail Intelligence)
// ============================================================================

export type DomainEventType =
  | 'purchase_registered'
  | 'price_changed'
  | 'recipe_cooked'
  | 'pantry_consumed'
  | 'waste_registered'
  | 'shopping_completed'
  | 'list_generated'

export interface DomainEventDTO {
  id: string
  type: DomainEventType
  label: string
  aggregateType: string | null
  aggregateId: string | null
  payload: Record<string, unknown>
  version: number
  occurredAt: string
}

export interface EventStreamDTO {
  generatedAt: string
  total: number
  byType: { type: DomainEventType; label: string; count: number }[]
  events: DomainEventDTO[]
  sourcing: { note: string; guarantees: string[] }
}

export interface GraphLayerDTO {
  type: string
  label: string
  nodeType: string
  icon: string
  nodes: number
}

export interface GraphEdgeTypeDTO {
  relation: string
  label: string
  count: number
  weight: number
}

export interface GraphTopEdgeDTO {
  from: string
  to: string
  weight: number
  relation: string
}

export interface GraphDTO {
  generatedAt: string
  householdName: string
  totalNodes: number
  totalEdges: number
  density: number
  layers: GraphLayerDTO[]
  edgeTypes: GraphEdgeTypeDTO[]
  topConsumed: GraphTopEdgeDTO[]
  topStored: GraphTopEdgeDTO[]
  topWasted: GraphTopEdgeDTO[]
  topMarkets: GraphTopEdgeDTO[]
  topRecipes: GraphTopEdgeDTO[]
  promotions: { market: string; ingredient: string; label: string; price: number }[]
}

export interface ScoreComponentDTO {
  key: string
  label: string
  value: number
  detail: string
}

export type ScoreKey = 'financial' | 'food' | 'sustainability' | 'resilience'

export interface ScoresDTO {
  generatedAt: string
  householdName: string
  financial: number
  food: number
  sustainability: number
  resilience: number
  average: number
  band: string
  components: Record<ScoreKey, ScoreComponentDTO[]>
  metrics: {
    monthlySpend: number
    spendPerResident: number
    volatilityCv: number
    wastePct: number
    nutritionSharePct: number
    processingSharePct: number
    distinctCategories: number
    distinctIngredients: number
    avgMarketDistanceKm: number
    promoDependencePct: number
    planningRatePct: number
    pantryDepthPct: number
    mealsCompleted30d: number
    residents: number
  }
}

export interface ScoreHistoryPointDTO {
  computedAt: string
  financial: number
  food: number
  sustainability: number
  resilience: number
  average: number
  band: string
}

export interface ScoreHistoryDTO {
  householdId: string
  snapshots: ScoreHistoryPointDTO[]
}

export interface FeatureRowDTO {
  entityType: string
  entityId: string
  entityLabel: string
  featureKey: string
  value: number | null
  text: string | null
  computedAt: string
}

export interface FeatureStoreDTO {
  generatedAt: string
  totalFeatures: number
  lastComputedAt: string
  freshnessMinutes: number
  byEntity: { household: number; ingredient: number; market: number }
  features: FeatureRowDTO[]
  mlReadiness: { note: string; readyFor: string[] }
  _oldestIso?: string
}

export interface DataAssetDTO {
  generatedAt: string
  households: number
  domainEvents: { total: number; byType: { type: string; label: string; count: number }[]; last7Days: number }
  knowledgeGraph: { totalEdges: number; avgEdgesPerHousehold: number; byRelation: { relation: string; label: string; count: number }[] }
  features: { total: number; byEntity: { household: number; ingredient: number; market: number }; distinctKeys: number }
  scores: { snapshots: number; avgFinancial: number; avgFood: number; avgSustainability: number; avgResilience: number; bandDistribution: { band: string; count: number }[] }
  roadmap: { phase: string; title: string; description: string; status: 'concluido' | 'em_curso' | 'planeado' }[]
}

// ============================================================================
// HOME INTELLIGENCE PLATFORM — Copilot Doméstico (tipos partilhados)
// Contratos de src/lib/home-intelligence.ts re-exportados para o frontend
// ============================================================================

export type {
  HomeIntelligenceDTO,
  ExpiryAlertDTO,
  ConsumptionProfileDTO,
  StockoutPredictionDTO,
  RecipeIntelDTO,
  FinanceDTO,
  ForecastSeriesDTO,
  PriceEvolutionRowDTO,
  ExecutiveIndicesDTO,
  RecipePurchasePlanDTO,
  AvgPriceInfo,
} from '@/lib/home-intelligence'
