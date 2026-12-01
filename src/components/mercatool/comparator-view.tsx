'use client'

// FASE 2.3 — Comparador Multi-Mercado (hub com sub-tabs)
// Comparação automática · Compra Ótima · Compras da Semana · Mercados · A Minha Poupança
import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, CalendarDays, Coins, Layers, LoaderCircle, RefreshCw, Scale, Sparkles, Store } from 'lucide-react'

import { api } from '@/lib/api'
import { useAppStore } from '@/lib/store'
import { toast } from '@/hooks/use-toast'
import { shouldShowHelp, usePreferences } from '@/hooks/use-preferences'
import type { HelpKey, PreferencesDTO, SyncResponseDTO } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CompareTab } from './comparator/compare-tab'
import { OptimalTab } from './comparator/optimal-tab'
import { WeeklyTab } from './comparator/weekly-tab'
import { MarketsTab } from './comparator/markets-tab'
import { SavingsTab } from './comparator/savings-tab'
import { ProductTab } from './comparator/product-tab'
import { HelpDialog } from './comparator/help-dialog'
import { useCartFlow } from './comparator/use-cart-flow'

type SubTab = 'comparacao' | 'otima' | 'semanal' | 'mercados' | 'poupanca' | 'produto'

const HELP_BY_TAB: Partial<Record<SubTab, { key: HelpKey; storage: string; title: string; description: string }>> = {
  comparacao: {
    key: 'showMarketHelp',
    storage: 'mercatool.help.market',
    title: 'Comparação de Mercados',
    description:
      'Compare automaticamente os preços dos ingredientes entre vários supermercados e descubra onde poupar mais.',
  },
  otima: {
    key: 'showOptimalHelp',
    storage: 'mercatool.help.optimal',
    title: 'Compra Ótima',
    description:
      'O motor de otimização distribui os seus produtos por Continente, Mercadona, Pingo Doce e Auchan para encontrar o menor custo total, considerando combustível, distância, portes de entrega e valor mínimo de encomenda.',
  },
  semanal: {
    key: 'showWeeklyListHelp',
    storage: 'mercatool.help.weekly',
    title: 'Compras da Semana',
    description:
      'Todos os produtos necessários para as receitas da semana são agrupados automaticamente por mercado para facilitar as compras.',
  },
  poupanca: {
    key: 'showSavingsHelp',
    storage: 'mercatool.help.savings',
    title: 'A Minha Poupança',
    description:
      'Acompanhe o total gasto, o total poupado, o mercado mais económico do mês e a sua economia média — tudo histórico mês a mês.',
  },
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

export function ComparatorView({ refreshKey }: { refreshKey: number }) {
  const { household, refresh } = useAppStore()
  const householdId = household?.id ?? null

  const { prefs, update, saveHelp } = usePreferences(householdId)
  const [activeTab, setActiveTab] = useState<SubTab>('comparacao')
  const [helpOpenKey, setHelpOpenKey] = useState<HelpKey | null>(null)
  const [helpConfig, setHelpConfig] = useState<{ title: string; description: string; storage: string } | null>(null)
  const [syncing, setSyncing] = useState(false)
  const visitedRef = useRef<Set<string>>(new Set([activeTab]))

  const cartFlow = useCartFlow({ householdId, showHelp: prefs?.showCartHelp !== false, saveHelp })

  // Pop-ups contextuais: apenas na primeira utilização de cada funcionalidade
  useEffect(() => {
    const cfg = HELP_BY_TAB[activeTab]
    if (!cfg || !prefs) return
    if (visitedRef.current.has(`shown-${activeTab}`)) return
    visitedRef.current.add(`shown-${activeTab}`)
    if (shouldShowHelp(prefs, cfg.key, cfg.storage)) {
      setHelpConfig({ title: cfg.title, description: cfg.description, storage: cfg.storage })
      const t = setTimeout(() => setHelpOpenKey(cfg.key), 350)
      return () => clearTimeout(t)
    }
  }, [activeTab, prefs])

  function handleTabChange(value: string) {
    setActiveTab(value as SubTab)
    if (!visitedRef.current.has(value)) visitedRef.current.add(value)
  }

  // Sincronização live dos preços (APIs dos supermercados)
  const handleSync = useCallback(async () => {
    setSyncing(true)
    try {
      const res = await api.post<SyncResponseDTO>('/api/supermarkets/sync', {})
      const updated = res.results.reduce((acc, r) => acc + r.updated, 0)
      const skipped = res.results.reduce((acc, r) => acc + r.cachedSkipped, 0)
      if (updated > 0 || skipped > 0) {
        toast({
          title: 'Sincronização concluída',
          description:
            updated > 0
              ? `${updated} preços atualizados em direto.`
              : 'Preços ainda recentes em memória — nada a atualizar.',
        })
      } else {
        toast({ title: 'Fontes em direto indisponíveis', description: 'Mantidos os preços em cache. Tente novamente mais tarde.' })
      }
      refresh()
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setSyncing(false)
    }
  }, [refresh])

  function updatePrefs(patch: Partial<PreferencesDTO>) {
    void update(patch)
  }

  if (!household) return null

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Scale className="size-5" />
          </div>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Comparador Multi-Mercado</h2>
            <p className="text-muted-foreground">
              Compare mercados, otimize a divisão da compra e acompanhe as suas poupanças.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          className="shrink-0 self-start sm:self-auto"
          onClick={() => void handleSync()}
          disabled={syncing}
        >
          {syncing ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          {syncing ? 'A sincronizar...' : 'Atualizar preços'}
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="comparacao" className="gap-1.5">
            <Layers className="size-4" /> Comparação
          </TabsTrigger>
          <TabsTrigger value="otima" className="gap-1.5">
            <Sparkles className="size-4" /> Compra Ótima
          </TabsTrigger>
          <TabsTrigger value="semanal" className="gap-1.5">
            <CalendarDays className="size-4" /> Compras da Semana
          </TabsTrigger>
          <TabsTrigger value="mercados" className="gap-1.5">
            <Store className="size-4" /> Mercados
          </TabsTrigger>
          <TabsTrigger value="poupanca" className="gap-1.5">
            <Coins className="size-4" /> A Minha Poupança
          </TabsTrigger>
          <TabsTrigger value="produto" className="gap-1.5">
            <BarChart3 className="size-4" /> Produto
          </TabsTrigger>
        </TabsList>

        <TabsContent value="comparacao" className="space-y-4">
          <CompareTab
            householdId={household.id}
            refreshKey={refreshKey}
            prefs={prefs}
            onUpdatePrefs={updatePrefs}
            onCart={cartFlow.runCart}
          />
        </TabsContent>

        <TabsContent value="otima" className="space-y-4">
          <OptimalTab householdId={household.id} prefs={prefs} onCart={cartFlow.runCart} />
        </TabsContent>

        <TabsContent value="semanal" className="space-y-4">
          <WeeklyTab householdId={household.id} refreshKey={refreshKey} onCart={cartFlow.runCart} />
        </TabsContent>

        <TabsContent value="mercados" className="space-y-4">
          <MarketsTab householdId={household.id} refreshKey={refreshKey} prefs={prefs} onUpdatePrefs={updatePrefs} />
        </TabsContent>

        <TabsContent value="poupanca" className="space-y-4">
          <SavingsTab householdId={household.id} />
        </TabsContent>

        <TabsContent value="produto" className="space-y-4">
          <ProductTab householdId={household.id} refreshKey={refreshKey} />
        </TabsContent>
      </Tabs>

      {/* Pop-ups contextuais de primeira utilização */}
      {helpConfig && helpOpenKey && (
        <HelpDialog
          open={helpOpenKey !== null}
          onOpenChange={(open) => {
            if (!open) setHelpOpenKey(null)
          }}
          title={helpConfig.title}
          description={helpConfig.description}
          storageKey={helpConfig.storage}
          prefKey={helpOpenKey}
          onSavePreference={saveHelp}
        />
      )}

      {/* Pop-up + diálogo do Carrinho Inteligente */}
      {cartFlow.dialogs}
    </div>
  )
}
