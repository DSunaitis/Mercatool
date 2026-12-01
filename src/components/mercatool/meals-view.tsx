'use client'

// Módulo Refeições — plano do dia, IA, conclusão com atualização de stock
// + Receitas de Influencers e Chefs renomados (todas as funcionalidades disponíveis)
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api, formatEuro, formatQty, MEAL_TYPE_LABELS } from '@/lib/api'
import { trackEvent } from '@/lib/track'
import { RecipeDialog } from '@/components/mercatool/recipe-dialog'
import type { CreatorsRecipesDTO, MealDTO, MealPlanDTO, RecipeDTO, RecipeIntelDTO, RecipePurchasePlanDTO, HomeIntelligenceDTO } from '@/lib/types'
import {
  UtensilsCrossed,
  Sparkles,
  RefreshCw,
  Check,
  X,
  Eye,
  Clock,
  Flame,
  CheckCircle2,
  AlertCircle,
  ChefHat,
  Sun,
  Sunrise,
  Moon,
  Wand2,
  Plus,
  BadgeCheck,
  Star,
  ShoppingBag,
  PiggyBank,
  Leaf,
  Timer,
  Store,
  CalendarRange,
} from 'lucide-react'

const MEAL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'pequeno-almoco': Sunrise,
  almoco: Sun,
  jantar: Moon,
}

interface StockUpdate {
  ingredientName: string
  from: number
  to: number
  unit: string
}

interface WeekDay {
  date: string
  plan: MealPlanDTO | null
}

export function MealsView({ refreshKey }: { refreshKey: number }) {
  const { household, user, refresh } = useAppStore()
  const { toast } = useToast()
  const [plan, setPlan] = useState<MealPlanDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<string | null>(null)

  const [recipeOpen, setRecipeOpen] = useState<RecipeDTO | null>(null)
  const [completion, setCompletion] = useState<StockUpdate[] | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiRecipes, setAiRecipes] = useState<RecipeDTO[] | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [week, setWeek] = useState<WeekDay[] | null>(null)
  const [creators, setCreators] = useState<CreatorsRecipesDTO | null>(null)
  const [creatorsLoading, setCreatorsLoading] = useState(true)

  // IA de Receitas — imediatas / parciais / por validade + plano de compra
  const [intel, setIntel] = useState<HomeIntelligenceDTO | null>(null)
  const [purchasePlan, setPurchasePlan] = useState<RecipePurchasePlanDTO | null>(null)
  const [purchaseLoading, setPurchaseLoading] = useState(false)
  const [purchaseAdding, setPurchaseAdding] = useState(false)

  function loadIntel() {
    if (!household) return
    api
      .get<HomeIntelligenceDTO>(`/api/home-intelligence?householdId=${household.id}`)
      .then(setIntel)
      .catch(() => setIntel(null))
  }

  function loadCreators() {
    if (!household) return
    setCreatorsLoading(true)
    api
      .get<CreatorsRecipesDTO>(`/api/recipes/creators?householdId=${household.id}`)
      .then((res) => setCreators(res))
      .catch(() => setCreators(null))
      .finally(() => setCreatorsLoading(false))
  }

  function loadPlan() {
    if (!household) return
    api
      .get<{ plan: MealPlanDTO | null }>(`/api/meals?householdId=${household.id}`)
      .then((res) => setPlan(res.plan))
      .catch((e) => toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro no plano', variant: 'destructive' }))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadPlan()
    loadCreators()
    loadIntel()
    api
      .get<{ days: WeekDay[] }>(`/api/meals?householdId=${household?.id}&week=1`)
      .then((res) => setWeek(res.days))
      .catch(() => setWeek(null))
  }, [household?.id, refreshKey])

  function mealDetail(meal: MealDTO) {
    setRecipeOpen(meal.recipe)
  }

  function openCreatorRecipe(recipe: RecipeDTO) {
    trackEvent('chef_recipe_view', recipe.name)
    setRecipeOpen(recipe)
  }

  async function regenerate() {
    if (!household) return
    setActing('regen')
    try {
      const res = await api.post<{ plan: MealPlanDTO }>('/api/meals', { householdId: household.id, regenerate: true })
      setPlan(res.plan)
      toast({ title: 'Plano atualizado', description: 'Novas refeições com base no teu stock.' })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao regenerar', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  async function aiSuggest() {
    if (!household) return
    setAiOpen(true)
    setAiLoading(true)
    setAiRecipes(null)
    try {
      const res = await api.post<{ recipes: RecipeDTO[] }>('/api/recipes/suggest', {
        householdId: household.id,
        count: 2,
      })
      setAiRecipes(res.recipes)
    } catch (e) {
      const err = e as Error & { code?: string }
      toast({
        title: 'IA indisponível',
        description: err.message,
        variant: err.code?.startsWith('LIMITE') ? 'default' : 'destructive',
      })
      setAiOpen(false)
    } finally {
      setAiLoading(false)
    }
  }

  async function addToPlan(recipe: RecipeDTO) {
    if (!household) return
    try {
      const res = await api.post<{ plan: MealPlanDTO }>('/api/meals', {
        householdId: household.id,
        recipeId: recipe.id,
        mealType: recipe.mealType,
      })
      setPlan(res.plan)
      setAiOpen(false)
      toast({ title: 'Receita adicionada ao plano', description: recipe.name })
      refresh()
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao adicionar', variant: 'destructive' })
    }
  }

  async function setMealStatus(meal: MealDTO, status: 'concluida' | 'nao_fez' | 'pendente') {
    setActing(meal.id)
    try {
      const res = await api.patch<{ meal: MealDTO; stockUpdates: StockUpdate[] }>(`/api/meals/${meal.id}`, { status })
      loadPlan()
      if (status === 'concluida') {
        setCompletion(res.stockUpdates)
        refresh()
      } else {
        toast({
          title: status === 'nao_fez' ? 'Refeição registada como não feita' : 'Refeição reaberta',
          description: status === 'nao_fez' ? 'O stock não foi alterado.' : meal.recipe.name,
        })
      }
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro na refeição', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  async function replaceMeal(meal: MealDTO) {
    setActing(meal.id)
    try {
      const res = await api.patch<{ meal: MealDTO }>(`/api/meals/${meal.id}`, { replace: true })
      loadPlan()
      toast({ title: 'Receita substituída', description: res.meal.recipe.name })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Sem alternativas', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  // IA de Receitas: abrir plano de compra da receita (secção 10)
  async function openPurchasePlan(recipe: RecipeIntelDTO) {
    if (!household) return
    setPurchaseLoading(true)
    try {
      const res = await api.get<RecipePurchasePlanDTO>(`/api/recipes/${recipe.recipeId}/purchase?householdId=${household.id}`)
      setPurchasePlan(res)
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro no plano de compra', variant: 'destructive' })
    } finally {
      setPurchaseLoading(false)
    }
  }

  // IA de Receitas: adicionar ingredientes em falta à lista ativa
  async function addMissingToList() {
    if (!household || !purchasePlan) return
    setPurchaseAdding(true)
    try {
      for (const m of purchasePlan.missing) {
        await api.post('/api/shopping-list/items', {
          householdId: household.id,
          ingredientId: m.ingredientId,
          quantity: m.qty,
          reason: `Receita: ${purchasePlan.recipe.name}`,
        })
      }
      toast({
        title: 'Ingredientes adicionados à lista',
        description: `${purchasePlan.missing.length} artigos para «${purchasePlan.recipe.name}» (~${formatEuro(purchasePlan.totalCost)}).`,
      })
      setPurchasePlan(null)
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao adicionar à lista', variant: 'destructive' })
    } finally {
      setPurchaseAdding(false)
    }
  }

  if (!household) return null

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <UtensilsCrossed className="size-5" />
          </span>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Refeições</h2>
            <p className="text-muted-foreground">Plano de hoje gerado com o teu stock disponível</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={regenerate} disabled={acting === 'regen'} className="gap-1.5">
            <RefreshCw className={`size-4 ${acting === 'regen' ? 'animate-spin' : ''}`} /> Regenerar
          </Button>
          <Button size="sm" onClick={aiSuggest} className="gap-1.5">
            <Sparkles className="size-4" /> Sugestões IA
          </Button>
        </div>
      </div>

      {/* IA de Receitas — Copilot culinário com base no stock */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ChefHat className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Copilot de Receitas
            <span className="text-xs font-normal text-muted-foreground">o que podes cozinhar com o teu stock</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {/* Dashboard de Receitas */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-3.5 text-emerald-600" /> Receita Imediata</p>
              {intel ? <p className="mt-1 text-2xl font-bold">{intel.recipes.immediateCount}</p> : <Skeleton className="mt-2 h-7 w-14" />}
              <p className="text-[11px] text-muted-foreground">executáveis com stock atual</p>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShoppingBag className="size-3.5 text-amber-500" /> Compra Parcial</p>
              {intel ? <p className="mt-1 text-2xl font-bold">{intel.recipes.partialCount}</p> : <Skeleton className="mt-2 h-7 w-14" />}
              <p className="text-[11px] text-muted-foreground">faltam poucos ingredientes</p>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><PiggyBank className="size-3.5 text-emerald-600" /> Poupança Potencial</p>
              {intel ? <p className="mt-1 text-2xl font-bold">{formatEuro(intel.recipes.potentialSavings)}</p> : <Skeleton className="mt-2 h-7 w-14" />}
              <p className="text-[11px] text-muted-foreground">receitas sem comprar nada</p>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Leaf className="size-3.5 text-emerald-600" /> Desperdício Evitado</p>
              {intel ? <p className="mt-1 text-2xl font-bold">{formatEuro(intel.recipes.wasteAvoidedTotal)}</p> : <Skeleton className="mt-2 h-7 w-14" />}
              <p className="text-[11px] text-muted-foreground">receitas por validade</p>
            </div>
          </div>

          <Tabs defaultValue="imediatas" className="mt-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="imediatas">Imediatas</TabsTrigger>
              <TabsTrigger value="parciais">Parciais</TabsTrigger>
              <TabsTrigger value="validade">Por Validade</TabsTrigger>
            </TabsList>

            {/* Receitas totalmente disponíveis */}
            <TabsContent value="imediatas" className="mt-3">
              {!intel ? (
                <Skeleton className="h-20 w-full" />
              ) : intel.recipes.immediate.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Sem receitas executáveis agora. Adiciona produtos ao inventário.</p>
              ) : (
                <div className="grid max-h-96 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                  {intel.recipes.immediate.map((r) => (
                    <div key={r.recipeId} className="rounded-xl border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="truncate font-semibold">{r.name}</h4>
                          <p className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Clock className="size-3" /> {r.timeMinutes} min · <Flame className="size-3" /> {r.calories} kcal
                          </p>
                        </div>
                        <Badge className="shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Pronta</Badge>
                      </div>
                      {r.expiringUsed.length > 0 ? (
                        <p className="mt-1.5 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                          <Timer className="size-3" /> Usa: {r.expiringUsed.join(', ')}
                        </p>
                      ) : null}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">valor da refeição: {formatEuro(r.totalValue)}</span>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setRecipeOpen({ id: r.recipeId, name: r.name, description: null, steps: [], mealType: 'almoco', timeMinutes: r.timeMinutes, calories: r.calories, isPremium: false, source: 'sistema', ingredients: r.ingredients.map((ing, idx) => ({ id: `${r.recipeId}-${idx}`, quantity: ing.qty, unit: ing.unit, ingredient: { id: `${r.recipeId}-i-${idx}`, name: ing.name, unit: ing.unit } })) })} className="gap-1">
                            <Eye className="size-3.5" /> Ver
                          </Button>
                          <Button size="sm" onClick={() => { const stub = { id: r.recipeId, name: r.name, description: null, steps: [], mealType: 'almoco', timeMinutes: r.timeMinutes, calories: r.calories, isPremium: false, source: 'sistema', ingredients: [] } as unknown as RecipeDTO; void addToPlan(stub) }} className="gap-1">
                            <Plus className="size-3.5" /> Planeia
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Receitas parcialmente disponíveis */}
            <TabsContent value="parciais" className="mt-3">
              {!intel ? (
                <Skeleton className="h-20 w-full" />
              ) : intel.recipes.partial.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Sem receitas parciais relevantes agora.</p>
              ) : (
                <div className="grid max-h-96 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                  {intel.recipes.partial.map((r) => (
                    <div key={r.recipeId} className="rounded-xl border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="truncate font-semibold">{r.name}</h4>
                          <p className="text-xs text-muted-foreground">{r.timeMinutes} min · {r.calories} kcal</p>
                        </div>
                        <Badge variant="secondary" className="shrink-0">{r.availabilityPct}%</Badge>
                      </div>
                      <div className="mt-2 space-y-1">
                        {r.missing.map((m) => (
                          <p key={m.ingredientId} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <AlertCircle className="size-3 shrink-0 text-amber-500" />
                            Falta: {m.name} {formatQty(m.qty)} {m.unit} ({formatEuro(m.price)})
                          </p>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">comprar: {formatEuro(r.missingCost)}</span>
                        <Button size="sm" variant="outline" onClick={() => openPurchasePlan(r)} disabled={purchaseLoading} className="gap-1">
                          <ShoppingBag className="size-3.5" /> Plano de Compra
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Receitas recomendadas por validade */}
            <TabsContent value="validade" className="mt-3">
              {!intel ? (
                <Skeleton className="h-20 w-full" />
              ) : intel.recipes.expiryPriority.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Nada em risco de expirar — sem recomendações urgentes.</p>
              ) : (
                <div className="space-y-2">
                  {intel.recipes.expiryPriority.map((r, i) => (
                    <div key={r.recipeId} className={`rounded-xl border p-3 ${i === 0 ? 'border-amber-300 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20' : ''}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-semibold">{r.name}</h4>
                          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><Timer className="size-3 text-amber-500" /> consumir primeiro: {r.expiringUsed.join(', ')}</span>
                            {r.availabilityPct < 100 ? <span>· {r.availabilityPct}% disponível</span> : null}
                          </p>
                        </div>
                        <Badge className="shrink-0 gap-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                          <Leaf className="size-3" /> evita {formatEuro(r.wasteAvoided)}
                        </Badge>
                      </div>
                      {r.missing.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">Faltam {r.missing.length} ingredientes ({formatEuro(r.missingCost)})</p>
                          <Button size="sm" variant="outline" onClick={() => openPurchasePlan(r)} disabled={purchaseLoading} className="gap-1">
                            <ShoppingBag className="size-3.5" /> Plano de Compra
                          </Button>
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">Podes cozinhar agora — nada a comprar.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Plano do dia */}
      <div className="space-y-4">
        {loading ? (
          [1, 2, 3].map((i) => <Skeleton key={i} className="h-40 w-full" />)
        ) : plan && plan.meals.length > 0 ? (
          plan.meals.map((meal) => {
            const Icon = MEAL_ICONS[meal.mealType] ?? Sun
            const done = meal.status === 'concluida'
            const skipped = meal.status === 'nao_fez'
            return (
              <Card key={meal.id} className={done ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20' : undefined}>
                <CardContent className="p-4 md:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        <Icon className="size-5" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {MEAL_TYPE_LABELS[meal.mealType] ?? meal.mealType}
                        </p>
                        <h3 className="text-lg font-bold leading-tight">{meal.recipe.name}</h3>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" /> {meal.recipe.timeMinutes} min
                          </span>
                          <span className="flex items-center gap-1">
                            <Flame className="size-3" /> {meal.recipe.calories} kcal
                          </span>
                          {meal.recipe.source === 'ia' && (
                            <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">IA</Badge>
                          )}
                          {done && (
                            <Badge className="gap-1 bg-emerald-600 text-white">
                              <CheckCircle2 className="size-3" /> Concluída
                            </Badge>
                          )}
                          {skipped && <Badge className="gap-1 bg-muted text-muted-foreground">Não feita</Badge>}
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => mealDetail(meal)} className="gap-1.5">
                      <Eye className="size-4" /> Ver
                    </Button>
                  </div>

                  {/* Ingredientes vs stock */}
                  <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                    {meal.recipe.ingredients.map((ri) => (
                      <div key={ri.id} className="flex items-center gap-1.5 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs">
                        {meal.availability >= 100 ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <AlertCircle className="size-3.5 text-amber-500" />
                        )}
                        <span className="truncate">
                          {ri.ingredient.name} {formatQty(ri.quantity)}
                          {ri.unit !== 'un' ? ri.unit : ' un'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Tenho ingredientes</span>
                      <span className="font-semibold">{meal.availability}%</span>
                    </div>
                    <Progress value={meal.availability} className="h-2" />
                  </div>

                  {/* Ações */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => setMealStatus(meal, 'concluida')}
                      disabled={acting === meal.id || done}
                      className="gap-1.5"
                    >
                      <Check className="size-4" /> {done ? 'Concluída' : 'Concluído'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setMealStatus(meal, 'nao_fez')}
                      disabled={acting === meal.id || skipped}
                      className="gap-1.5"
                    >
                      <X className="size-4" /> Não Fiz
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => replaceMeal(meal)}
                      disabled={acting === meal.id}
                      className="gap-1.5"
                    >
                      <RefreshCw className="size-4" /> Substituir
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <ChefHat className="size-10 text-muted-foreground/40" />
              <p className="font-medium">Sem plano para hoje</p>
              <p className="text-sm text-muted-foreground">Gera um plano baseado no teu stock ou pede sugestões à IA.</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={regenerate} className="gap-1.5">
                  <Wand2 className="size-4" /> Gerar plano
                </Button>
                <Button size="sm" onClick={aiSuggest} className="gap-1.5">
                  <Sparkles className="size-4" /> Sugestões IA
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Planeamento semanal (aberto a todos os utilizadores) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarRange className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Planeamento Semanal
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {!week ? (
            <Skeleton className="h-20 w-full" />
          ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {week.map((d) => {
                  const dayName = new Date(d.date).toLocaleDateString('pt-PT', { weekday: 'short' })
                  const dayNum = new Date(d.date).getDate()
                  const isToday = new Date(d.date).toDateString() === new Date().toDateString()
                  return (
                    <div
                      key={d.date}
                      className={`rounded-lg border p-3 ${isToday ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-700 dark:bg-emerald-950/30' : ''}`}
                    >
                      <p className="text-xs font-semibold uppercase text-muted-foreground">
                        {dayName} {dayNum}
                      </p>
                      {d.plan && d.plan.meals.length > 0 ? (
                        <ul className="mt-1.5 space-y-1">
                          {d.plan.meals.map((m) => (
                            <li key={m.id} className="truncate text-xs" title={m.recipe.name}>
                              {m.recipe.name}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1.5 text-xs text-muted-foreground">—</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

      {/* Receitas de Influencers e Chefs renomados (apoio ao Creator Economy) */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ChefHat className="size-5 text-amber-500" />
            <div>
              <h3 className="font-bold leading-tight">Receitas de Chefs e Influencers</h3>
              <p className="text-sm text-muted-foreground">
                Criadores da comunidade MercaTool — abertas a todos os utilizadores registados
              </p>
            </div>
          </div>
          <Badge className="gap-1 bg-amber-100 text-amber-800">
            <BadgeCheck className="size-3" /> Creator Economy
          </Badge>
        </div>

        {creatorsLoading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-40 rounded-xl" />
            ))}
          </div>
        ) : !creators || creators.recipes.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Brevemente novas receitas dos nossos criadores.
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Perfis dos criadores */}
            <div className="mb-3 flex flex-wrap gap-2">
              {creators.creators.map((c) => (
                <div key={c.id} className="flex items-center gap-2.5 rounded-full border bg-card px-3 py-1.5">
                  <span className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    {c.displayName[0]}
                  </span>
                  <div className="leading-tight">
                    <p className="flex items-center gap-1 text-sm font-semibold">
                      {c.displayName}
                      {c.verified ? <BadgeCheck className="size-3.5 text-emerald-600" /> : null}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Star className="size-3 fill-amber-400 text-amber-400" /> {c.rating.toFixed(1)} · {c.recipeCount} receitas
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {creators.recipes.map((r) => (
                <Card key={r.id} className="border-amber-300">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-bold leading-tight">{r.name}</h4>
                        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <BadgeCheck className="size-3.5 text-emerald-600" /> {r.creatorName}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" /> {r.timeMinutes} min
                          </span>
                          <span className="flex items-center gap-1">
                            <Flame className="size-3" /> {r.calories} kcal
                          </span>
                          <span>{MEAL_TYPE_LABELS[r.mealType] ?? r.mealType}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Badge className="gap-1 bg-amber-100 text-amber-800">
                        <ChefHat className="size-3" /> Assinatura do criador
                      </Badge>
                      <Button size="sm" onClick={() => openCreatorRecipe(r)} className="gap-1.5">
                        <Eye className="size-4" /> Ver Receita
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Diálogo receita */}
      <RecipeDialog
        recipe={recipeOpen}
        open={!!recipeOpen}
        onOpenChange={(o) => !o && setRecipeOpen(null)}
      />

      {/* Diálogo plano de compra da receita (Compras para Receitas) */}
      <Dialog open={!!purchasePlan} onOpenChange={(o) => !o && setPurchasePlan(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingBag className="size-5 text-emerald-600" /> Comprar para «{purchasePlan?.recipe.name ?? '...'}»
            </DialogTitle>
            <DialogDescription>Disponível no stock, ingredientes em falta e preço médio histórico.</DialogDescription>
          </DialogHeader>
          {purchaseLoading || !purchasePlan ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <div className="space-y-4">
              {purchasePlan.available.length > 0 ? (
                <div>
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Disponível ({purchasePlan.available.length})</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {purchasePlan.available.map((a) => (
                      <Badge key={a.ingredientId} variant="secondary" className="gap-1">
                        <Check className="size-3" /> {a.name} {formatQty(a.qty)} {a.unit}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
              <Separator />
              {purchasePlan.missing.length > 0 ? (
                <div>
                  <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">Em falta ({purchasePlan.missing.length})</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {purchasePlan.missing.map((m) => (
                      <li key={m.ingredientId} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                        <span className="font-medium">{m.name} <span className="text-muted-foreground">{formatQty(m.qty)} {m.unit}</span></span>
                        <span className="text-right text-xs text-muted-foreground">
                          {formatEuro(m.avgPrice)} <span className="font-semibold text-foreground">· {formatEuro(m.lineTotal)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-emerald-600 dark:text-emerald-400">Tens tudo — pode cozinhar já!</p>
              )}
              <div className="rounded-xl border bg-muted/40 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Custo estimado total</span>
                  <span className="text-lg font-bold">{formatEuro(purchasePlan.totalCost)}</span>
                </div>
                {purchasePlan.preferredMarket ? (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Store className="size-3.5 text-emerald-600" /> Supermercado preferencial: <span className="font-semibold text-foreground">{purchasePlan.preferredMarket.name}</span> · {formatEuro(purchasePlan.preferredMarket.total)} ({purchasePlan.preferredMarket.coveragePct}% cobertura)
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">Sem preços suficientes para recomendar mercado.</p>
                )}
              </div>
              {purchasePlan.missing.length > 0 ? (
                <Button onClick={addMissingToList} disabled={purchaseAdding} className="w-full gap-1.5">
                  <ShoppingBag className="size-4" /> {purchaseAdding ? 'A adicionar...' : `Adicionar ${purchasePlan.missing.length} em falta à lista`}
                </Button>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Diálogo confirmação de consumo */}
      <Dialog open={!!completion} onOpenChange={(o) => !o && setCompletion(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-emerald-600" /> Refeição Concluída
            </DialogTitle>
            <DialogDescription>O stock da tua casa foi atualizado automaticamente.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-1.5">
            {completion?.map((u) => (
              <li key={u.ingredientName} className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <span className="font-medium">{u.ingredientName}</span>
                <span className="flex items-center gap-1.5">
                  {formatQty(u.from)} → <span className="font-bold text-emerald-700 dark:text-emerald-300">{formatQty(u.to)}</span> {u.unit}
                </span>
              </li>
            ))}
          </ul>
          <Button onClick={() => setCompletion(null)} className="w-full">
            Fechar
          </Button>
        </DialogContent>
      </Dialog>

      {/* Diálogo sugestões IA */}
      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-5 text-emerald-600" /> Receitas geradas pela IA
            </DialogTitle>
            <DialogDescription>Com base no teu stock, preferências e restrições.</DialogDescription>
          </DialogHeader>
          {aiLoading ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <div className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-2.5 animate-bounce rounded-full bg-emerald-500" style={{ animationDelay: `${i * 150}ms` }} />
                ))}
              </div>
              <p className="text-sm text-muted-foreground">A IA está a cozinhar ideias...</p>
            </div>
          ) : (
            <div className="space-y-3">
              {aiRecipes?.map((r) => (
                <div key={r.id} className="rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold">{r.name}</h4>
                      <p className="text-sm text-muted-foreground">{r.description}</p>
                      <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" /> {r.timeMinutes} min
                        </span>
                        <span className="flex items-center gap-1">
                          <Flame className="size-3" /> {r.calories} kcal
                        </span>
                        <span>{MEAL_TYPE_LABELS[r.mealType] ?? r.mealType}</span>
                      </div>
                    </div>
                    <Button size="sm" onClick={() => addToPlan(r)} className="gap-1.5">
                      <Plus className="size-4" /> Adicionar
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.ingredients.map((ri) => (
                      <Badge key={ri.id} variant="secondary">
                        {ri.ingredient.name} {formatQty(ri.quantity)}
                        {ri.unit !== 'un' ? ri.unit : ' un'}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
              {aiRecipes && aiRecipes.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">A IA não conseguiu criar receitas agora. Tenta novamente.</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
