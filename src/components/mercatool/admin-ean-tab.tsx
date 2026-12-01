'use client'

// Base EAN Portugal — gestão e alimentação da base de códigos de barras PT.
// A base alimenta a digitalização de códigos (Inventário) e o matching de
// faturas submetidas por imagem. Admin pode pesquisar e adicionar produtos
// (marca própria, produtos novos, correções) — source 'admin'.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { api } from '@/lib/api'
import { ScanBarcode, Search, Plus, Loader2, Database, CheckCircle2 } from 'lucide-react'

interface EanItem {
  id: string
  ean: string
  name: string
  brand: string | null
  category: string | null
  unit: string
  quantity: number
  location: string | null
  source: string
  verified: boolean
  ingredientId: string | null
  createdAt: string
}

const LOCATIONS = ['Frigorífico', 'Congelador', 'Despensa', 'Fruitaria', 'Padaria']
const UNITS = ['un', 'emb', 'kg', 'g', 'l', 'ml']
const SOURCE_LABELS: Record<string, string> = {
  seed: 'Seed',
  user: 'Utilizador',
  admin: 'Admin',
  off: 'Open Food Facts',
}

export function AdminEanTab() {
  const { toast } = useToast()
  const [items, setItems] = useState<EanItem[]>([])
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  // Formulário de adição
  const [formEan, setFormEan] = useState('')
  const [formName, setFormName] = useState('')
  const [formBrand, setFormBrand] = useState('')
  const [formCategory, setFormCategory] = useState('')
  const [formUnit, setFormUnit] = useState('un')
  const [formQty, setFormQty] = useState('1')
  const [formLocation, setFormLocation] = useState<string>('Despensa')

  const load = useCallback(async (q: string) => {
    setLoading(true)
    try {
      const res = await api.get<{ items: EanItem[]; total: number }>(
        `/api/admin/ean?limit=100${q ? `&q=${encodeURIComponent(q)}` : ''}`,
      )
      setItems(res.items)
      setTotal(res.total)
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao carregar base EAN', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load('')
  }, [load])

  // Debounce da pesquisa
  useEffect(() => {
    const t = window.setTimeout(() => void load(query), 350)
    return () => window.clearTimeout(t)
  }, [query, load])

  const eanValid = useMemo(() => /^\d{8,14}$/.test(formEan), [formEan])
  const formValid = eanValid && formName.trim().length >= 2

  async function saveProduct() {
    if (!formValid) return
    setSaving(true)
    try {
      await api.post<{ item: EanItem }>('/api/admin/ean', {
        ean: formEan,
        name: formName.trim(),
        brand: formBrand.trim() || null,
        category: formCategory.trim() || null,
        unit: formUnit,
        quantity: Number(formQty) || 1,
        location: formLocation === 'none' ? null : formLocation,
        verified: true,
      })
      toast({ title: 'Produto adicionado à base EAN', description: `${formName.trim()} (${formEan}) já está disponível para digitalização.` })
      setDialogOpen(false)
      setFormEan('')
      setFormName('')
      setFormBrand('')
      setFormCategory('')
      setFormUnit('un')
      setFormQty('1')
      setFormLocation('Despensa')
      void load(query)
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao guardar produto', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <Database className="size-4.5" />
            </span>
            <div>
              <h3 className="font-semibold">Base EAN Portugal</h3>
              <p className="text-xs text-muted-foreground">
                {total.toLocaleString('pt-PT')} códigos registados — alimenta a digitalização e o matching de faturas.
              </p>
            </div>
          </div>
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pesquisar EAN, produto ou marca..."
                className="min-h-11 pl-8"
                aria-label="Pesquisar na base EAN"
              />
            </div>
            <Button onClick={() => setDialogOpen(true)} className="gap-1.5">
              <Plus className="size-4" /> Adicionar
            </Button>
          </div>
        </div>

        <div className="mt-4 max-h-96 overflow-y-auto rounded-lg border">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow>
                <TableHead className="w-32">EAN</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Conteúdo</TableHead>
                <TableHead>Local</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead className="text-right">Catálogo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center">
                    <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                    {query ? 'Nenhum produto encontrado para a pesquisa.' : 'A base está vazia — adiciona o primeiro produto.'}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.ean}</TableCell>
                    <TableCell>
                      <p className="font-medium">{p.name}</p>
                      {p.brand ? <p className="text-xs text-muted-foreground">{p.brand}</p> : null}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.category ?? '—'}</TableCell>
                    <TableCell className="text-sm tabular-nums">
                      {p.quantity} {p.unit}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.location ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-[10px]">
                        {SOURCE_LABELS[p.source] ?? p.source}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {p.ingredientId ? (
                        <Badge className="gap-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                          <CheckCircle2 className="size-3" /> vinculado
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Diálogo de adição de produto */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanBarcode className="size-5 text-emerald-600" /> Adicionar à Base EAN
            </DialogTitle>
            <DialogDescription>
              O produto fica imediatamente disponível na digitalização de códigos e no matching de faturas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ean-ean">Código EAN</Label>
              <Input
                id="ean-ean"
                inputMode="numeric"
                value={formEan}
                onChange={(e) => setFormEan(e.target.value.replace(/\D/g, '').slice(0, 14))}
                placeholder="Ex.: 5601234000016"
                autoFocus
              />
              {formEan.length > 0 && !eanValid ? (
                <p className="text-xs text-destructive">EAN tem 8 a 14 dígitos numéricos.</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ean-name">Nome do produto</Label>
              <Input
                id="ean-name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ex.: Leite Meio Gordo Mimosa 1L"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ean-brand">Marca</Label>
                <Input id="ean-brand" value={formBrand} onChange={(e) => setFormBrand(e.target.value)} placeholder="Ex.: Mimosa" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ean-cat">Categoria</Label>
                <Input
                  id="ean-cat"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  placeholder="Ex.: Laticínios"
                  list="ean-categories"
                />
                <datalist id="ean-categories">
                  {['Laticínios', 'Bebidas', 'Condimentos', 'Massas', 'Arroz', 'Proteínas', 'Congelados', 'Padaria', 'Vegetais', 'Frutas'].map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ean-unit">Unidade</Label>
                <Select value={formUnit} onValueChange={setFormUnit}>
                  <SelectTrigger id="ean-unit" className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNITS.map((u) => (
                      <SelectItem key={u} value={u}>{u}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ean-qty">Conteúdo por embalagem</Label>
                <Input id="ean-qty" type="number" min="0" step="0.1" inputMode="decimal" value={formQty} onChange={(e) => setFormQty(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ean-loc">Local de arrumação sugerido</Label>
              <Select value={formLocation} onValueChange={setFormLocation}>
                <SelectTrigger id="ean-loc" className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCATIONS.map((l) => (
                    <SelectItem key={l} value={l}>{l}</SelectItem>
                  ))}
                  <SelectItem value="none">Sem sugestão</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={saveProduct} disabled={!formValid || saving} className="gap-1.5">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              {saving ? 'A guardar...' : 'Guardar na base'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
