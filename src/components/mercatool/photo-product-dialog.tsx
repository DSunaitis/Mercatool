'use client'

// Fase 2 — Foto do Produto: fotografa um alimento e a IA identifica-o
// para preencher automaticamente o formulário do inventário
import { useRef, useState } from 'react'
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
import type { IngredientDTO, ProductOcrDTO, PantryItemDTO } from '@/lib/types'
import {
  Camera,
  Loader2,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  CameraOff,
} from 'lucide-react'

const LOCATIONS = ['Frigorífico', 'Congelador', 'Despensa', 'Fruitaria', 'Padaria']
const UNITS = ['kg', 'un', 'l', 'emb', 'g', 'ml']

type Stage = 'upload' | 'analyzing' | 'confirm' | 'done'

export function PhotoProductDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { household, user, refresh } = useAppStore()
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  const [stage, setStage] = useState<Stage>('upload')
  const [preview, setPreview] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<ProductOcrDTO | null>(null)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('un')
  const [ingredientId, setIngredientId] = useState<string>('')
  const [quantity, setQuantity] = useState('1')
  const [minQuantity, setMinQuantity] = useState('0')
  const [expirationDate, setExpirationDate] = useState('')
  const [location, setLocation] = useState('Despensa')
  const [saving, setSaving] = useState(false)

  function reset() {
    setStage('upload')
    setPreview(null)
    setAnalysis(null)
    setName('')
    setIngredientId('')
    setQuantity('1')
    setMinQuantity('0')
    setExpirationDate('')
    setLocation('Despensa')
    if (fileRef.current) fileRef.current.value = ''
  }

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Ficheiro inválido', description: 'Escolhe uma fotografia (JPG/PNG).', variant: 'destructive' })
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      toast({ title: 'Foto demasiado grande', description: 'O limite é 6 MB.', variant: 'destructive' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      setPreview(dataUrl)
      analyze(dataUrl)
    }
    reader.readAsDataURL(file)
  }

  async function analyze(dataUrl: string) {
    if (!household) return
    setStage('analyzing')
    try {
      const res = await api.post<ProductOcrDTO>('/api/ocr/product', {
        householdId: household.id,
        image: dataUrl,
      })
      setAnalysis(res)
      setName(res.name)
      setUnit(res.unit)
      setIngredientId(res.ingredientId ?? '')
      setStage('confirm')
    } catch (e) {
      toast({
        title: 'IA indisponível',
        description: e instanceof Error ? e.message : 'Erro ao analisar a foto',
        variant: 'destructive',
      })
      setStage('upload')
    }
  }

  async function save() {
    if (!household) return
    if (name.trim().length < 2) {
      toast({ title: 'Falta o nome', description: 'Confirma ou corrige o nome do produto.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      let ing = ingredientId ? null : null
      if (!ingredientId) {
        // Produto identificado mas sem correspondência: cria (ou reutiliza) pelo nome
        const created = await api.post<{ ingredient: IngredientDTO }>('/api/ingredients', {
          name: name.trim(),
          unit,
        })
        ing = created.ingredient
      }
      const res = await api.post<{ item: PantryItemDTO; merged: boolean }>('/api/pantry', {
        householdId: household.id,
        ingredientId: ingredientId || ing!.id,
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
      <DialogContent className="max-w-md max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-5 text-emerald-600" /> Foto do Produto
          </DialogTitle>
          <DialogDescription>
            Fotografa o alimento e a IA identifica o produto para preencher os dados automaticamente.
          </DialogDescription>
        </DialogHeader>

        {stage === 'upload' && (
          <div className="space-y-4">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleFile(f)
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 px-6 py-10 transition-colors hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/20 dark:hover:bg-emerald-900/30"
            >
              <span className="flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <Camera className="size-7" />
              </span>
              <span className="font-semibold">Fotografar produto</span>
              <span className="text-sm text-muted-foreground">Um alimento centrado e bem iluminado</span>
            </button>
          </div>
        )}

        {stage === 'analyzing' && (
          <div className="flex flex-col items-center gap-4 py-10">
            {preview && <img src={preview} alt="Pré-visualização do produto" className="max-h-40 rounded-lg border object-contain" />}
            <Loader2 className="size-8 animate-spin text-emerald-600" />
            <p className="text-sm text-muted-foreground">A IA está a identificar o produto...</p>
          </div>
        )}

        {stage === 'confirm' && analysis && (
          <div className="space-y-4">
            {preview && <img src={preview} alt="Foto do produto" className="max-h-36 rounded-lg border object-contain" />}
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 dark:border-emerald-800 dark:bg-emerald-950/30">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <Sparkles className="size-4 text-emerald-600" /> Produto identificado
              </p>
              <Badge variant="secondary" className="text-[10px]">{analysis.confidence}% certeza</Badge>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pp-name">Nome</Label>
              <Input id="pp-name" value={name} onChange={(e) => { setName(e.target.value); setIngredientId('') }} />
              {analysis.suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {analysis.suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setIngredientId(s.id); setName(s.name); setUnit(s.unit) }}
                      className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                        ingredientId === s.id
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-background hover:bg-muted'
                      }`}
                    >
                      <CategoryIcon icon={s.category?.icon} className="size-3" /> {s.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pp-unit">Unidade</Label>
                <Select value={unit} onValueChange={setUnit}>
                  <SelectTrigger id="pp-unit" className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNITS.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-qty">Quantidade</Label>
                <Input
                  id="pp-qty"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pp-exp">Validade</Label>
                <Input id="pp-exp" type="date" value={expirationDate} onChange={(e) => setExpirationDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-loc">Local</Label>
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger id="pp-loc" className="min-h-11">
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
              <Button variant="outline" className="flex-1 gap-1.5" onClick={reset}>
                <RotateCcw className="size-4" /> Outra foto
              </Button>
              <Button className="flex-1" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                {saving ? 'A guardar...' : 'Guardar'}
              </Button>
            </div>
          </div>
        )}

        {stage === 'done' && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <CheckCircle2 className="size-6" />
            </span>
            <p className="font-semibold">Produto adicionado ao inventário</p>
            <Button onClick={() => onOpenChange(false)}>Concluir</Button>
          </div>
        )}

        {stage === 'upload' && (
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <CameraOff className="size-3.5" /> Sem correspondência exata? Podes corrigir o nome antes de guardar.
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
