'use client'

// Módulo Inventário — pesquisa, filtros, adicionar/editar/remover produtos
import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api, daysUntilExpiration, formatDate, formatEuro, formatQty } from '@/lib/api'
import { CategoryIcon } from '@/components/mercatool/category-icon'
import type { IngredientDTO, PantryItemDTO, HomeIntelligenceDTO } from '@/lib/types'
import { BarcodeDialog } from '@/components/mercatool/barcode-dialog'
import { PhotoProductDialog } from '@/components/mercatool/photo-product-dialog'
import { ReceiptDialog } from '@/components/mercatool/receipt-dialog'
import {
  Refrigerator,
  Search,
  Plus,
  Pencil,
  Trash2,
  ScanBarcode,
  Camera,
  Receipt,
  SlidersHorizontal,
  UtensilsCrossed,
  Wallet,
  AlertTriangle,
  Timer,
} from 'lucide-react'

const LOCATIONS = ['Frigorífico', 'Congelador', 'Despensa', 'Fruitaria', 'Padaria']

interface AddForm {
  ingredientId: string
  ingredientName: string
  quantity: string
  minQuantity: string
  expirationDate: string
  location: string
}

const EMPTY_FORM: AddForm = { ingredientId: '', ingredientName: '', quantity: '1', minQuantity: '0', expirationDate: '', location: 'Despensa' }

export function InventoryView({ refreshKey }: { refreshKey: number }) {
  const { household, user, refresh } = useAppStore()
  const { toast } = useToast()
  const [items, setItems] = useState<PantryItemDTO[] | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [expiryFilter, setExpiryFilter] = useState<string>('all')
  const [locationFilter, setLocationFilter] = useState<string>('all')

  // adicionar
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState<AddForm>(EMPTY_FORM)
  const [suggestions, setSuggestions] = useState<IngredientDTO[]>([])
  const [saving, setSaving] = useState(false)

  // editar
  const [editItem, setEditItem] = useState<PantryItemDTO | null>(null)
  const [editForm, setEditForm] = useState<AddForm>(EMPTY_FORM)
  const [deleteItem, setDeleteItem] = useState<PantryItemDTO | null>(null)

  // Fase 2 — captura de produtos
  const [barcodeOpen, setBarcodeOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)

  // Home Intelligence — validade preditiva + registo de consumo
  const [intel, setIntel] = useState<HomeIntelligenceDTO | null>(null)
  const [consumeItem, setConsumeItem] = useState<PantryItemDTO | null>(null)
  const [consumeAction, setConsumeAction] = useState<'consume' | 'waste'>('consume')
  const [consumeQty, setConsumeQty] = useState('1')
  const [savingConsume, setSavingConsume] = useState(false)

  function load() {
    if (!household) return
    api
      .get<{ items: PantryItemDTO[] }>(`/api/pantry?householdId=${household.id}`)
      .then((res) => setItems(res.items))
      .catch((e) => toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro no inventário', variant: 'destructive' }))
    api
      .get<HomeIntelligenceDTO>(`/api/home-intelligence?householdId=${household.id}`)
      .then(setIntel)
      .catch(() => setIntel(null))
  }

  useEffect(() => {
    load()
  }, [household?.id, refreshKey])

  // Autocomplete de ingredientes
  useEffect(() => {
    if (!addOpen) return
    const q = form.ingredientName.trim()
    const t = setTimeout(() => {
      api
        .get<{ ingredients: IngredientDTO[] }>(`/api/ingredients?q=${encodeURIComponent(q)}`)
        .then((res) => setSuggestions(res.ingredients))
        .catch(() => setSuggestions([]))
    }, 250)
    return () => clearTimeout(t)
  }, [form.ingredientName, addOpen])

  const categories = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items ?? []) {
      if (item.ingredient.category) map.set(item.ingredient.category.name, item.ingredient.category.icon)
    }
    return [...map.entries()]
  }, [items])

  const filtered = useMemo(() => {
    let list = items ?? []
    const q = search.trim().toLowerCase()
    if (q) list = list.filter((i) => i.ingredient.name.toLowerCase().includes(q))
    if (categoryFilter !== 'all') list = list.filter((i) => i.ingredient.category?.name === categoryFilter)
    if (locationFilter !== 'all') list = list.filter((i) => i.location === locationFilter)
    if (expiryFilter !== 'all') {
      list = list.filter((i) => {
        const d = daysUntilExpiration(i.expirationDate)
        if (expiryFilter === 'expired') return d !== null && d <= 0
        if (expiryFilter === '3d') return d !== null && d <= 3
        if (expiryFilter === '7d') return d !== null && d <= 7
        return true
      })
    }
    return list
  }, [items, search, categoryFilter, expiryFilter, locationFilter])

  function pickIngredient(ing: IngredientDTO) {
    setForm((f) => ({ ...f, ingredientId: ing.id, ingredientName: ing.name }))
    setSuggestions([])
  }

  async function saveAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!household) return
    if (!form.ingredientId) {
      toast({ title: 'Falta o produto', description: 'Escolhe um produto da lista de sugestões.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await api.post<{ item: PantryItemDTO; merged: boolean }>('/api/pantry', {
        householdId: household.id,
        ingredientId: form.ingredientId,
        quantity: Number(form.quantity) || 1,
        minQuantity: Number(form.minQuantity) || 0,
        expirationDate: form.expirationDate || null,
        location: form.location,
      })
      toast({
        title: res.merged ? 'Produto atualizado' : 'Produto adicionado',
        description: `${res.item.ingredient.name}: ${formatQty(res.item.quantity)} ${res.item.unit} em ${res.item.location}.`,
      })
      setAddOpen(false)
      setForm(EMPTY_FORM)
      load()
      refresh()
    } catch (err) {
      toast({
        title: 'Erro',
        description: err instanceof Error ? err.message : 'Não foi possível adicionar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  function openEdit(item: PantryItemDTO) {
    setEditItem(item)
    setEditForm({
      ingredientId: item.ingredient.id,
      ingredientName: item.ingredient.name,
      quantity: String(item.quantity),
      minQuantity: String(item.minQuantity),
      expirationDate: item.expirationDate ? item.expirationDate.slice(0, 10) : '',
      location: item.location,
    })
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editItem) return
    setSaving(true)
    try {
      await api.patch(`/api/pantry/${editItem.id}`, {
        quantity: Number(editForm.quantity),
        minQuantity: Number(editForm.minQuantity) || 0,
        expirationDate: editForm.expirationDate || null,
        location: editForm.location,
      })
      toast({ title: 'Produto atualizado', description: editItem.ingredient.name })
      setEditItem(null)
      load()
    } catch (err) {
      toast({ title: 'Erro', description: err instanceof Error ? err.message : 'Erro ao atualizar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteItem) return
    try {
      await api.delete(`/api/pantry/${deleteItem.id}`)
      toast({ title: 'Produto removido', description: deleteItem.ingredient.name })
      setDeleteItem(null)
      load()
      refresh()
    } catch (err) {
      toast({ title: 'Erro', description: err instanceof Error ? err.message : 'Erro ao remover', variant: 'destructive' })
    }
  }

  function expiryBadge(d: number | null) {
    if (d === null) return <Badge variant="secondary">Sem validade</Badge>
    if (d <= 0) return <Badge className="bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300">Expirado</Badge>
    if (d <= 3) return <Badge className="bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300">{d}d</Badge>
    if (d <= 7) return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">{d}d</Badge>
    return <Badge variant="secondary">{d}d</Badge>
  }

  function openConsume(item: PantryItemDTO, action: 'consume' | 'waste') {
    setConsumeItem(item)
    setConsumeAction(action)
    setConsumeQty(action === 'waste' ? String(Math.max(0.1, Math.min(item.quantity, 1))) : '1')
  }

  async function confirmConsume() {
    if (!consumeItem) return
    const qty = Number(consumeQty)
    if (!qty || qty <= 0) {
      toast({ title: 'Quantidade inválida', description: 'Indica uma quantidade maior que zero.', variant: 'destructive' })
      return
    }
    setSavingConsume(true)
    try {
      await api.post(`/api/pantry/${consumeItem.id}`, { action: consumeAction, quantity: qty })
      toast({
        title: consumeAction === 'waste' ? 'Desperdício registado' : 'Consumo registado',
        description: `${consumeItem.ingredient.name}: ${formatQty(qty)} ${consumeItem.unit}.`,
      })
      setConsumeItem(null)
      load()
      refresh()
    } catch (err) {
      toast({ title: 'Erro', description: err instanceof Error ? err.message : 'Erro ao registar consumo', variant: 'destructive' })
    } finally {
      setSavingConsume(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Refrigerator className="size-5" />
          </span>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Inventário</h2>
            <p className="text-muted-foreground">
              {items ? `${items.length} produtos` : 'A carregar...'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setBarcodeOpen(true)} className="gap-1.5">
            <ScanBarcode className="size-4" /> <span className="hidden sm:inline">Código de Barras</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPhotoOpen(true)} className="gap-1.5">
            <Camera className="size-4" /> <span className="hidden sm:inline">Foto Produto</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setReceiptOpen(true)} className="gap-1.5">
            <Receipt className="size-4" /> <span className="hidden sm:inline">Talão Compra</span>
          </Button>
          <Button size="sm" onClick={() => setAddOpen(true)} className="gap-1.5">
            <Plus className="size-4" /> Adicionar Produto
          </Button>
        </div>
      </div>

      {/* Pesquisa e filtros */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar produto..."
              className="pl-9"
              aria-label="Pesquisar produto"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="size-4 text-muted-foreground" />
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[150px] min-h-11" aria-label="Filtrar por categoria">
                <SelectValue placeholder="Categoria" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as categorias</SelectItem>
                {categories.map(([name, icon]) => (
                  <SelectItem key={name} value={name}>
                    <span className="flex items-center gap-2">
                      <CategoryIcon icon={icon} className="size-3.5" /> {name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={expiryFilter} onValueChange={setExpiryFilter}>
              <SelectTrigger className="w-[140px] min-h-11" aria-label="Filtrar por validade">
                <SelectValue placeholder="Validade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toda a validade</SelectItem>
                <SelectItem value="3d">Expiram em 3 dias</SelectItem>
                <SelectItem value="7d">Expiram em 7 dias</SelectItem>
                <SelectItem value="expired">Já expirados</SelectItem>
              </SelectContent>
            </Select>
            <Select value={locationFilter} onValueChange={setLocationFilter}>
              <SelectTrigger className="w-[140px] min-h-11" aria-label="Filtrar por localização">
                <SelectValue placeholder="Localização" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os locais</SelectItem>
                {LOCATIONS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Resumo inteligente do stock */}
      {intel ? (
        <Card>
          <CardContent className="grid grid-cols-2 gap-4 p-4 md:grid-cols-4">
            <div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><Wallet className="size-3.5" /> Valor em Stock</p>
              <p className="text-xl font-bold">{formatEuro(intel.inventory.stockValue)}</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><Timer className="size-3.5" /> Cobertura Alimentar</p>
              <p className="text-xl font-bold">{intel.inventory.coverageDays} dias</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><AlertTriangle className="size-3.5" /> Valor em Risco</p>
              <p className={`text-xl font-bold ${intel.expiry.atRiskValue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {formatEuro(intel.expiry.atRiskValue)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><UtensilsCrossed className="size-3.5" /> Consumo Médio</p>
              <p className="text-xl font-bold">
                {formatEuro(intel.finance.forecasts.find((f) => f.days === 30)?.amount ?? 0)}<span className="text-xs font-normal text-muted-foreground">/mês</span>
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Lista */}
      <Card>
        <CardContent className="p-2 md:p-4">
          {!items ? (
            <div className="space-y-2 p-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <Refrigerator className="size-10 text-muted-foreground/40" />
              <p className="font-medium">Sem produtos</p>
              <p className="text-sm text-muted-foreground">Adiciona o primeiro produto ao inventário.</p>
              <Button size="sm" className="mt-2 gap-1.5" onClick={() => setAddOpen(true)}>
                <Plus className="size-4" /> Adicionar Produto
              </Button>
            </div>
          ) : (
            <ul className="divide-y">
              {filtered.map((item) => {
                const d = daysUntilExpiration(item.expirationDate)
                const alert = intel?.expiry.alerts.find((a) => a.pantryItemId === item.id)
                const risk = alert && alert.atRiskQty > 0 ? alert : null
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted/50">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CategoryIcon icon={item.ingredient.category?.icon} className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.ingredient.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.ingredient.category?.name ?? 'Sem categoria'} · {item.location}
                        {alert && alert.dailyRate > 0 ? ` · ${alert.dailyRate} ${item.unit}/dia` : ''}
                        {alert && alert.effectiveDays !== null ? ` · validade efetiva ${alert.effectiveDays}d` : ''}
                      </p>
                      {risk ? (
                        <p className="mt-0.5 text-xs font-medium text-red-600 dark:text-red-400">
                          Risco de desperdício: {risk.atRiskQty} {item.unit} (~{formatEuro(risk.atRiskValue)}) antes da validade
                        </p>
                      ) : null}
                    </div>
                    <Badge variant="outline" className="font-medium">
                      {formatQty(item.quantity)} {item.unit}
                    </Badge>
                    <div className="flex items-center gap-2">
                      <span className="hidden text-xs text-muted-foreground sm:inline">
                        {item.expirationDate ? `Validade: ${formatDate(item.expirationDate)}` : 'Sem validade'}
                      </span>
                      {expiryBadge(d)}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                        onClick={() => openConsume(item, 'consume')}
                        aria-label={`Registar consumo de ${item.ingredient.name}`}
                      >
                        <UtensilsCrossed className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9 text-amber-500 hover:text-amber-600"
                        onClick={() => openConsume(item, 'waste')}
                        aria-label={`Registar desperdício de ${item.ingredient.name}`}
                      >
                        <AlertTriangle className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-9" onClick={() => openEdit(item)} aria-label={`Editar ${item.ingredient.name}`}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9 text-red-500 hover:text-red-600"
                        onClick={() => setDeleteItem(item)}
                        aria-label={`Remover ${item.ingredient.name}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Diálogo adicionar */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adicionar Produto</DialogTitle>
            <DialogDescription>Regista um produto com quantidade, validade e localização.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAdd} className="space-y-4">
            <div className="relative space-y-1.5">
              <Label htmlFor="add-name">Nome</Label>
              <Input
                id="add-name"
                value={form.ingredientName}
                onChange={(e) => setForm((f) => ({ ...f, ingredientName: e.target.value, ingredientId: '' }))}
                placeholder="Ex.: Peito de Frango"
                autoComplete="off"
                required
              />
              {suggestions.length > 0 && form.ingredientName && !form.ingredientId && (
                <ul className="absolute inset-x-0 top-full z-10 max-h-48 overflow-y-auto rounded-lg border bg-popover shadow-md">
                  {suggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => pickIngredient(s)}
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-muted"
                      >
                        <CategoryIcon icon={s.category?.icon} className="size-4 text-muted-foreground" />
                        {s.name}
                        <span className="ml-auto text-xs text-muted-foreground">{s.category?.name ?? ''}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="add-qty">Quantidade</Label>
                <Input
                  id="add-qty"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={form.quantity}
                  onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-min">Mínimo</Label>
                <Input
                  id="add-min"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={form.minQuantity}
                  onChange={(e) => setForm((f) => ({ ...f, minQuantity: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="add-exp">Validade</Label>
                <Input
                  id="add-exp"
                  type="date"
                  value={form.expirationDate}
                  onChange={(e) => setForm((f) => ({ ...f, expirationDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-loc">Local</Label>
                <Select value={form.location} onValueChange={(v) => setForm((f) => ({ ...f, location: v }))}>
                  <SelectTrigger id="add-loc" className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCATIONS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? 'A guardar...' : 'Guardar'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Diálogo editar */}
      <Dialog open={!!editItem} onOpenChange={(o) => !o && setEditItem(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Produto</DialogTitle>
            <DialogDescription>{editItem?.ingredient.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-qty">Quantidade</Label>
                <Input
                  id="edit-qty"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={editForm.quantity}
                  onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-min">Mínimo</Label>
                <Input
                  id="edit-min"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={editForm.minQuantity}
                  onChange={(e) => setEditForm((f) => ({ ...f, minQuantity: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-exp">Validade</Label>
                <Input
                  id="edit-exp"
                  type="date"
                  value={editForm.expirationDate}
                  onChange={(e) => setEditForm((f) => ({ ...f, expirationDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-loc">Local</Label>
                <Select value={editForm.location} onValueChange={(v) => setEditForm((f) => ({ ...f, location: v }))}>
                  <SelectTrigger id="edit-loc" className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCATIONS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? 'A guardar...' : 'Guardar alterações'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Diálogo registar consumo/desperdício */}
      <Dialog open={!!consumeItem} onOpenChange={(o) => !o && setConsumeItem(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{consumeAction === 'waste' ? 'Registar Desperdício' : 'Registar Consumo'}</DialogTitle>
            <DialogDescription>
              {consumeItem?.ingredient.name} — {formatQty(consumeItem?.quantity ?? 0)} {consumeItem?.unit} em stock
              {consumeAction === 'waste' ? '. Registar desperdício alimenta os índices de sustentabilidade.' : '. O stock é atualizado automaticamente.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={consumeAction === 'consume' ? 'default' : 'outline'}
                onClick={() => setConsumeAction('consume')}
                className="gap-1.5"
              >
                <UtensilsCrossed className="size-4" /> Consumo
              </Button>
              <Button
                type="button"
                variant={consumeAction === 'waste' ? 'default' : 'outline'}
                onClick={() => setConsumeAction('waste')}
                className={`gap-1.5 ${consumeAction === 'waste' ? 'bg-red-600 hover:bg-red-700' : ''}`}
              >
                <AlertTriangle className="size-4" /> Desperdício
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="consume-qty">Quantidade ({consumeItem?.unit ?? 'un'})</Label>
              <Input
                id="consume-qty"
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={consumeQty}
                onChange={(e) => setConsumeQty(e.target.value)}
              />
            </div>
            <Button
              type="button"
              className={`w-full ${consumeAction === 'waste' ? 'bg-red-600 hover:bg-red-700' : ''}`}
              onClick={confirmConsume}
              disabled={savingConsume}
            >
              {savingConsume ? 'A registar...' : consumeAction === 'waste' ? 'Registar Desperdício' : 'Registar Consumo'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Fase 2 — captura por código de barras, foto e talão */}
      <BarcodeDialog open={barcodeOpen} onOpenChange={setBarcodeOpen} />
      <PhotoProductDialog open={photoOpen} onOpenChange={setPhotoOpen} />
      <ReceiptDialog open={receiptOpen} onOpenChange={setReceiptOpen} />

      {/* Confirmação de remoção */}
      <AlertDialog open={!!deleteItem} onOpenChange={(o) => !o && setDeleteItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover produto?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteItem && (
                <>
                  <span className="font-medium">{deleteItem.ingredient.name}</span> ({formatQty(deleteItem.quantity)}{' '}
                  {deleteItem.unit}) será removido do inventário.
                  {deleteItem.expirationDate && daysUntilExpiration(deleteItem.expirationDate) !== null && daysUntilExpiration(deleteItem.expirationDate)! <= 0 && (
                    <span className="mt-1 block">Como já expirou, será registado como desperdício nas estatísticas.</span>
                  )}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 text-white hover:bg-red-700">
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}