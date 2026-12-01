'use client'

// Fase 2 — Leitura de Código de Barras: introduz/digitaliza um EAN;
// se existir na Base EAN Portugal (ou no catálogo MercaTool ou na base
// externa Open Food Facts), os dados são preenchidos automaticamente (BDD).
// Digitalização por câmara via Barcode Detection API quando disponível.
import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api, formatQty } from '@/lib/api'
import { CategoryIcon } from '@/components/mercatool/category-icon'
import type { BarcodeIngredientDTO, IngredientDTO, PantryItemDTO } from '@/lib/types'
import {
  ScanBarcode,
  CheckCircle2,
  Search,
  Loader2,
  PackagePlus,
  XCircle,
  Camera,
} from 'lucide-react'

// Tipos mínimos da Barcode Detection API (Chrome/Edge/Safari 17+; fallback manual)
interface DetectedBarcode {
  rawValue: string
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>
}
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike

const LOCATIONS = ['Frigorífico', 'Congelador', 'Despensa', 'Fruitaria', 'Padaria']

type Stage = 'input' | 'found' | 'notfound' | 'done'

export function BarcodeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { household, user, refresh } = useAppStore()
  const { toast } = useToast()

  const [stage, setStage] = useState<Stage>('input')
  const [code, setCode] = useState('')
  const [looking, setLooking] = useState(false)
  const [product, setProduct] = useState<IngredientDTO | null>(null)
  const [externalBrand, setExternalBrand] = useState<string | null>(null)
  const [externalQty, setExternalQty] = useState<number | null>(null)
  const [sourceLabel, setSourceLabel] = useState<string | null>(null)
  const [locationSuggestion, setLocationSuggestion] = useState<string | null>(null)

  // câmara (Barcode Detection API)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimer = useRef<number | null>(null)
  const [scanning, setScanning] = useState(false)

  // formulário de stock (pré-preenchido quando produto encontrado)
  const [quantity, setQuantity] = useState('1')
  const [minQuantity, setMinQuantity] = useState('0')
  const [expirationDate, setExpirationDate] = useState('')
  const [location, setLocation] = useState('Despensa')
  const [saving, setSaving] = useState(false)

  // registar produto novo quando não existe
  const [newName, setNewName] = useState('')
  const [newUnit, setNewUnit] = useState('un')
  const [categories, setCategories] = useState<{ id: string; name: string; icon: string }[]>([])
  const [newCategoryId, setNewCategoryId] = useState('')

  useEffect(() => {
    if (open && stage === 'notfound' && categories.length === 0) {
      api
        .get<{ categories: { id: string; name: string; icon: string }[] }>('/api/categories')
        .then((res) => setCategories(res.categories))
        .catch(() => setCategories([]))
    }
  }, [open, stage, categories.length])

  function reset() {
    stopScan()
    setStage('input')
    setCode('')
    setProduct(null)
    setExternalBrand(null)
    setExternalQty(null)
    setSourceLabel(null)
    setLocationSuggestion(null)
    setQuantity('1')
    setMinQuantity('0')
    setExpirationDate('')
    setLocation('Despensa')
    setNewName('')
    setNewUnit('un')
    setNewCategoryId('')
  }

  const digits = code.replace(/\D/g, '')
  const valid = /^\d{8,14}$/.test(digits)

  async function runLookup(codeValue: string) {
    if (!/^\d{8,14}$/.test(codeValue)) {
      toast({ title: 'Código inválido', description: 'Um EAN tem 8 a 14 dígitos numéricos.', variant: 'destructive' })
      return
    }
    setLooking(true)
    try {
      const res = await api.get<BarcodeIngredientDTO>(`/api/barcode/${codeValue}`)
      if (res.ingredient.id) {
        // produto do catálogo MercaTool — pronto a guardar
        setProduct(res.ingredient)
        setSourceLabel(res.source ?? null)
        setLocationSuggestion(res.ingredient.location ?? null)
        if (res.ingredient.location) setLocation(res.ingredient.location)
        setQuantity('1')
        setStage('found')
      } else {
        // produto da Base EAN PT / base internacional — pré-preenche o registo
        setExternalBrand(res.ingredient.brand ?? null)
        setExternalQty(res.ingredient.quantity ?? null)
        setNewName(res.ingredient.name)
        setNewUnit(['kg', 'g', 'l', 'ml', 'un', 'emb'].includes(res.ingredient.unit) ? res.ingredient.unit : 'un')
        setSourceLabel(res.source ?? null)
        setLocationSuggestion(res.ingredient.location ?? null)
        setNewCategoryId(res.ingredient.category?.id ?? '')
        setStage('notfound')
        toast({
          title: res.source === 'ean_pt' ? 'Encontrado na Base EAN Portugal' : 'Encontrado na base internacional',
          description: `${res.ingredient.name} — confirma os dados para o registar.`,
        })
      }
    } catch (e) {
      const status = (e as Error & { status?: number }).status
      if (status === 404) {
        setExternalBrand(null)
        setExternalQty(null)
        setNewName('')
        setSourceLabel(null)
        setLocationSuggestion(null)
        setStage('notfound')
      } else {
        toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro na pesquisa', variant: 'destructive' })
      }
    } finally {
      setLooking(false)
    }
  }

  async function lookup() {
    if (!valid) {
      toast({ title: 'Código inválido', description: 'Um EAN tem 8 a 14 dígitos numéricos.', variant: 'destructive' })
      return
    }
    await runLookup(digits)
  }

  function stopScan() {
    if (scanTimer.current) {
      window.clearTimeout(scanTimer.current)
      scanTimer.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setScanning(false)
  }

  useEffect(() => {
    return () => stopScan()
  }, [])

  async function startScan() {
    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
    if (!Ctor) {
      toast({
        title: 'Digitalização indisponível',
        description: 'Este navegador não suporta a Barcode Detection API. Introduz o EAN manualmente.',
        variant: 'destructive',
      })
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      setScanning(true)
      requestAnimationFrame(() => {
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        void video.play()
        const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
        const tick = async () => {
          if (!streamRef.current) return
          if (video.readyState >= 2) {
            try {
              const results = await detector.detect(video)
              if (results.length > 0) {
                const raw = results[0].rawValue.replace(/\D/g, '')
                stopScan()
                setCode(raw)
                void runLookup(raw)
                return
              }
            } catch {
              // frame fora de foco — segue para o próximo
            }
          }
          scanTimer.current = window.setTimeout(() => void tick(), 350)
        }
        void tick()
      })
    } catch {
      toast({ title: 'Câmara indisponível', description: 'Autoriza o acesso à câmara para digitalizar.', variant: 'destructive' })
      setScanning(false)
    }
  }

  async function registerProduct() {
    if (newName.trim().length < 2) {
      toast({ title: 'Falta o nome', description: 'Indica o nome do produto para o registar.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await api.post<{ ingredient: IngredientDTO }>('/api/ingredients', {
        name: newName.trim(),
        unit: newUnit,
        categoryId: newCategoryId || null,
        barcode: digits,
        brand: externalBrand,
        quantity: externalQty,
        location: locationSuggestion,
      })
      setProduct(res.ingredient)
      if (externalQty != null && externalQty > 0) setQuantity(String(externalQty))
      setStage('found')
      toast({ title: 'Produto registado', description: `${res.ingredient.name} está na base de produtos.` })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao registar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  async function saveToPantry() {
    if (!household || !product) return
    setSaving(true)
    try {
      const res = await api.post<{ item: PantryItemDTO; merged: boolean }>('/api/pantry', {
        householdId: household.id,
        ingredientId: product.id,
        quantity: Number(quantity) || 1,
        minQuantity: Number(minQuantity) || 0,
        expirationDate: expirationDate || null,
        location,
      })
      setStage('done')
      refresh()
      toast({
        title: res.merged ? 'Stock atualizado' : 'Produto adicionado',
        description: `${res.item.ingredient.name}: ${formatQty(res.item.quantity)} ${res.item.unit} em ${res.item.location}.`,
      })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao guardar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanBarcode className="size-5 text-emerald-600" /> Código de Barras
          </DialogTitle>
          <DialogDescription>
            Introduz o EAN13 do produto — se existir na base, os dados são preenchidos automaticamente.
          </DialogDescription>
        </DialogHeader>

        {stage === 'input' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              lookup()
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="ean-input">Código EAN</Label>
              <Input
                id="ean-input"
                inputMode="numeric"
                placeholder="Ex.: 5601234000011"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 14))}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                {digits.length > 0 ? `${digits.length} dígitos` : '8 a 14 dígitos'}
              </p>
            </div>
            <Button type="submit" className="w-full gap-1.5" disabled={!valid || looking}>
              {looking ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              {looking ? 'A procurar...' : 'Procurar produto'}
            </Button>
            <Button type="button" variant="outline" className="w-full gap-1.5" onClick={startScan} disabled={scanning}>
              <Camera className="size-4" />
              {scanning ? 'A digitalizar...' : 'Digitalizar com a câmara'}
            </Button>
            {scanning && (
              <div className="overflow-hidden rounded-lg border">
                <video ref={videoRef} className="aspect-video w-full bg-black object-cover" muted playsInline aria-label="Pré-visualização da câmara" />
                <p className="bg-muted px-3 py-2 text-center text-xs text-muted-foreground">Aponta para o código de barras do produto</p>
              </div>
            )}
            <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Experimenta estes códigos da Base EAN PT:</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {['5601234000016', '5601234000023', '5601234000344'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCode(c)}
                    className="rounded border bg-background px-1.5 py-0.5 font-mono text-[11px] hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </form>
        )}

        {stage === 'notfound' && (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
              <XCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p className="text-amber-800 dark:text-amber-300">
                {externalBrand || sourceLabel ? (
                  <>
                    {sourceLabel === 'ean_pt'
                      ? 'Encontrado na Base EAN Portugal: '
                      : externalBrand
                        ? 'Encontrado na base internacional: '
                        : 'Encontrado na base de produtos: '}
                    <span className="font-semibold">{newName}</span>
                    {externalBrand ? <span> · {externalBrand}</span> : null}. Confirma e regista para futuras digitalizações.
                  </>
                ) : (
                  <>
                    O código <span className="font-mono font-semibold">{digits}</span> ainda não está na base de produtos.
                    Regista-o para o utilizar em futuras digitalizações.
                  </>
                )}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-name">Nome do produto</Label>
              <Input
                id="new-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Leite Meio Gordo Milbona"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-unit">Unidade</Label>
                <Select value={newUnit} onValueChange={setNewUnit}>
                  <SelectTrigger id="new-unit" className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['kg', 'un', 'l', 'emb'].map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-cat">Categoria</Label>
                <Select value={newCategoryId} onValueChange={setNewCategoryId}>
                  <SelectTrigger id="new-cat" className="min-h-11">
                    <SelectValue placeholder="Escolher" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="flex items-center gap-2">
                          <CategoryIcon icon={c.icon} className="size-3.5" /> {c.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setStage('input')}>
                Voltar
              </Button>
              <Button className="flex-1 gap-1.5" onClick={registerProduct} disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <PackagePlus className="size-4" />}
                Registar
              </Button>
            </div>
          </div>
        )}

        {stage === 'found' && product && (
          <div className="space-y-4">
            {/* Produto preenchido automaticamente */}
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 dark:border-emerald-800 dark:bg-emerald-950/30">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                <CategoryIcon icon={product.category?.icon} className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-bold">
                  {product.name}
                  <Badge className="gap-1 bg-emerald-600 text-[10px] text-white">
                    <CheckCircle2 className="size-3" /> auto
                  </Badge>
                </p>
                <p className="text-xs text-muted-foreground">
                  {product.category?.name ?? 'Sem categoria'} · unidade {product.unit} · EAN {product.barcode}
                  {sourceLabel === 'ean_pt' ? ' · Base EAN PT' : ''}
                </p>
              </div>
            </div>

            {/* Campos de stock para confirmar */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bc-qty">Quantidade</Label>
                <Input
                  id="bc-qty"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bc-min">Mínimo</Label>
                <Input
                  id="bc-min"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={minQuantity}
                  onChange={(e) => setMinQuantity(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bc-exp">Validade</Label>
                <Input id="bc-exp" type="date" value={expirationDate} onChange={(e) => setExpirationDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bc-loc">Local</Label>
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger id="bc-loc" className="min-h-11">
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
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={reset}>
                Outro código
              </Button>
              <Button className="flex-1" onClick={saveToPantry} disabled={saving}>
                {saving ? 'A guardar...' : 'Guardar no inventário'}
              </Button>
            </div>
          </div>
        )}

        {stage === 'done' && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <CheckCircle2 className="size-6" />
            </span>
            <p className="font-semibold">Produto guardado no inventário</p>
            <Button onClick={() => onOpenChange(false)}>Concluir</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
