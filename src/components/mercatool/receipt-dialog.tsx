'use client'

// Fase 2 — Leitura de Faturas por Imagem: carrega fotografia de uma fatura/talão,
// a IA interpreta de forma estruturada (loja, data, total, linhas com EAN,
// preços e promoções), o utilizador valida e importa para o inventário (BDD)
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api } from '@/lib/api'
import { CategoryIcon } from '@/components/mercatool/category-icon'
import type { ReceiptOcrDTO, ReceiptOcrItemDTO, ReceiptScanDTO } from '@/lib/types'
import {
  Receipt,
  Camera,
  ScanLine,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Upload,
  RotateCcw,
  Loader2,
  CalendarDays,
  History,
  Trash2,
} from 'lucide-react'

const LOCATIONS = ['Frigorífico', 'Congelador', 'Despensa', 'Fruitaria', 'Padaria']

type Step = 'upload' | 'processing' | 'review' | 'done'

interface ImportResult {
  imported: number
  skipped: number
  errors: string[]
}

export function ReceiptDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { household, user, refresh } = useAppStore()
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<Step>('upload')
  const [preview, setPreview] = useState<string | null>(null)
  const [result, setResult] = useState<ReceiptOcrDTO | null>(null)
  const [rows, setRows] = useState<
    (ReceiptOcrItemDTO & { include: boolean; selectedId: string })[]
  >([])
  const [location, setLocation] = useState('Despensa')
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)

  // Histórico de faturas submetidas por imagem (pipeline OCR, etapa 6)
  const [scans, setScans] = useState<ReceiptScanDTO[]>([])
  const [scansLoading, setScansLoading] = useState(false)

  const loadScans = useCallback(async () => {
    if (!household) return
    setScansLoading(true)
    try {
      const res = await api.get<{ scans: ReceiptScanDTO[] }>(
        `/api/ocr/receipt?householdId=${household.id}`,
      )
      setScans(res.scans)
    } catch {
      setScans([])
    } finally {
      setScansLoading(false)
    }
  }, [household])

  useEffect(() => {
    if (open) void loadScans()
  }, [open, loadScans])

  async function discardScan(scanId: string) {
    if (!household) return
    try {
      await api.delete<{ ok: boolean }>(
        `/api/ocr/receipt?scanId=${scanId}&householdId=${household.id}`,
      )
      setScans((ss) => ss.filter((s) => s.id !== scanId))
      toast({ title: 'Fatura descartada', description: 'Removida do histórico de faturas pendentes.' })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro ao descartar', variant: 'destructive' })
    }
  }

  function reset() {
    setStep('upload')
    setPreview(null)
    setResult(null)
    setRows([])
    setImportResult(null)
    setImporting(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Ficheiro inválido', description: 'Escolhe uma fotografia (JPG/PNG).', variant: 'destructive' })
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      toast({ title: 'Foto demasiado grande', description: 'O limite é 6 MB. Tenta reduzir a qualidade da foto.', variant: 'destructive' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      setPreview(dataUrl)
      processReceipt(dataUrl)
    }
    reader.readAsDataURL(file)
  }

  async function processReceipt(dataUrl: string) {
    if (!household) return
    setStep('processing')
    try {
      const res = await api.post<ReceiptOcrDTO>('/api/ocr/receipt', {
        householdId: household.id,
        image: dataUrl,
      })
      if (!res.items || res.items.length === 0) {
        toast({
          title: 'Nenhum produto detetado',
          description: 'Não encontrei produtos legíveis nesta fatura. Tenta uma foto mais nítida.',
          variant: 'destructive',
        })
        setStep('upload')
        return
      }
      setResult(res)
      setRows(res.items.map((it) => ({ ...it, include: it.ingredientId !== null, selectedId: it.ingredientId ?? '' })))
      setStep('review')
    } catch (e) {
      toast({
        title: 'Leitura indisponível',
        description: e instanceof Error ? e.message : 'Erro ao processar a fatura',
        variant: 'destructive',
      })
      setStep('upload')
    }
  }

  function updateRow(key: number, patch: Partial<ReceiptOcrItemDTO & { include: boolean; selectedId: string }>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  async function confirmImport() {
    if (!household) return
    const selected = rows.filter((r) => r.include && r.selectedId)
    if (selected.length === 0) {
      toast({ title: 'Nada para importar', description: 'Seleciona pelo menos um produto com correspondência.' })
      return
    }
    setImporting(true)
    try {
      // Secção 1: a compra é registada no histórico com preço unitário e loja
      // (Purchase + PurchaseItem) para alimentar Preço Médio pago / Último Preço.
      // scanId vincula a compra à fatura interpretada (histórico de faturas).
      const res = await api.post<{ ok: boolean; imported: number; total: number }>('/api/purchases', {
        householdId: household.id,
        storeName: result?.store ?? null,
        source: 'fatura',
        purchasedAt: result?.date ?? null,
        scanId: result?.scanId ?? null,
        items: selected.map((row) => ({
          ingredientId: row.selectedId,
          name: row.rawName,
          quantity: row.quantity,
          unit: row.unit,
          unitPrice: row.unitPrice ?? row.price ?? null,
          lineTotal: row.price != null ? Math.round(row.price * row.quantity * 100) / 100 : null,
          promotion: row.promotion,
          location,
          ean: row.ean,
        })),
      })
      setImportResult({ imported: res.imported, skipped: Math.max(0, selected.length - res.imported), errors: [] })
      setStep('done')
      refresh()
      void loadScans()
    } catch (e) {
      toast({
        title: 'Erro na importação',
        description: e instanceof Error ? e.message : 'Erro ao registar a compra',
        variant: 'destructive',
      })
      setImporting(false)
    }
  }

  const matchedCount = rows.filter((r) => r.selectedId).length

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset() }}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="size-5 text-emerald-600" /> Importar Fatura de Compra
          </DialogTitle>
          <DialogDescription>
            Tira uma fotografia à fatura ou talão e a IA lê, normaliza e valida os produtos antes de importares.
          </DialogDescription>
        </DialogHeader>

        {step === 'upload' && (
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
              <span className="font-semibold">Tirar foto ou escolher imagem</span>
              <span className="text-sm text-muted-foreground">
                Enquadra o talão inteiro com boa iluminação · JPG ou PNG até 6 MB
              </span>
            </button>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                A IA lê os produtos, quantidades, unidades e preços do talão — e valida a soma com o total da fatura.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                Antes de importar, validas cada linha e corriges o que for preciso.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                A compra fica no histórico com loja e preços — e os EANs confirmados aprendem-se na Base EAN Portugal.
              </li>
            </ul>

            {/* Histórico de faturas submetidas por imagem (pipeline OCR) */}
            <div className="rounded-xl border bg-muted/30 px-3 py-3">
              <div className="flex items-center gap-2">
                <History className="size-4 text-muted-foreground" />
                <p className="text-sm font-medium">Faturas recentes</p>
                {scansLoading ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : null}
              </div>
              {scans.length === 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Ainda sem faturas submetidas — a primeira fotografia entra aqui com o respetivo estado.
                </p>
              ) : (
                <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto pr-1">
                  {scans.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {s.store ?? 'Fatura sem loja identificada'}
                          {s.total != null ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">{s.total.toFixed(2)}€</span> : null}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {s.purchasedAt
                            ? new Date(s.purchasedAt).toLocaleDateString('pt-PT')
                            : new Date(s.createdAt).toLocaleDateString('pt-PT')}
                          {' · '}{s.itemsCount} linhas
                        </p>
                      </div>
                      {s.status === 'importado' ? (
                        <Badge variant="secondary" className="gap-1 text-[10px]">
                          <CheckCircle2 className="size-3 text-emerald-600" /> importada
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-amber-600">pendente</Badge>
                      )}
                      {s.status !== 'importado' && (
                        <button
                          type="button"
                          onClick={() => void discardScan(s.id)}
                          className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Descartar fatura de ${s.store ?? 'loja desconhecida'}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {step === 'processing' && (
          <div className="flex flex-col items-center gap-4 py-12">
            <span className="relative flex size-16 items-center justify-center">
              <ScanLine className="size-10 text-emerald-600" />
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
            </span>
            <p className="font-semibold">A ler o talão...</p>
            <p className="text-sm text-muted-foreground">A IA está a identificar os produtos e quantidades.</p>
          </div>
        )}

        {step === 'review' && result && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.store && <Badge variant="secondary">{result.store}</Badge>}
                {result.date && (
                  <Badge variant="outline" className="gap-1">
                    <CalendarDays className="size-3" />
                    {new Date(result.date).toLocaleDateString('pt-PT')}
                  </Badge>
                )}
                {result.total != null && <Badge variant="outline">Total {result.total.toFixed(2)}€</Badge>}
                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                  {result.items.length} produtos detetados
                </Badge>
              </div>
              <Button variant="ghost" size="sm" onClick={reset} className="gap-1.5">
                <RotateCcw className="size-4" /> Outra fatura
              </Button>
            </div>

            {/* Auditoria de consistência do pipeline OCR (etapa 5) */}
            {result.audit && (result.audit.warnings.length > 0 || result.audit.balanced === true) && (
              <div
                className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
                  result.audit.balanced === false || result.audit.warnings.length > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                }`}
              >
                {result.audit.balanced === false || result.audit.warnings.length > 0 ? (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">
                    {result.audit.balanced === true && result.audit.warnings.length === 0
                      ? 'Fatura consistente: a soma das linhas casa com o total declarado.'
                      : result.audit.sumLines != null
                        ? `Soma das linhas: ${result.audit.sumLines.toFixed(2)}€${result.audit.declaredTotal != null ? ` · Total da fatura: ${result.audit.declaredTotal.toFixed(2)}€` : ''}`
                        : 'Auditoria da fatura:'}
                  </p>
                  {result.audit.warnings.map((w, i) => (
                    <p key={i} className="text-xs">{w}</p>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2.5">
              <span className="text-sm font-medium">Local onde guardar:</span>
              <Select value={location} onValueChange={setLocation}>
                <SelectTrigger className="h-9 w-[160px]" aria-label="Local dos produtos importados">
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

            <ul className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
              {rows.map((r) => (
                <li key={r.key} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5">
                  <Checkbox
                    id={`inc-${r.key}`}
                    checked={r.include}
                    onCheckedChange={(v) => updateRow(r.key, { include: v === true })}
                    aria-label={`Incluir ${r.rawName}`}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`inc-${r.key}`} className="block cursor-pointer truncate text-sm font-medium">
                      {r.rawName}
                      {r.price != null && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{r.price.toFixed(2)}€</span>}
                    </label>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {r.ingredientId ? (
                        <Badge variant="secondary" className="gap-1 text-[10px]">
                          <CheckCircle2 className="size-3 text-emerald-600" /> {r.confidence}% correspondência
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1 text-[10px] text-amber-600">
                          <AlertCircle className="size-3" /> Sem correspondência na base
                        </Badge>
                      )}
                      {r.ean && (
                        <Badge variant="outline" className="font-mono text-[10px]">
                          EAN {r.ean}
                        </Badge>
                      )}
                      {r.promotion && (
                        <Badge className="bg-amber-100 text-amber-800 text-[10px] dark:bg-amber-900/40 dark:text-amber-300">
                          {r.promotion}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    inputMode="decimal"
                    value={r.quantity}
                    onChange={(e) => updateRow(r.key, { quantity: Number(e.target.value) || 0 })}
                    className="h-9 w-20"
                    aria-label={`Quantidade de ${r.rawName}`}
                  />
                  <span className="w-8 text-xs text-muted-foreground">{r.unit}</span>
                  <Select
                    value={r.selectedId}
                    onValueChange={(v) =>
                      updateRow(r.key, { selectedId: v, include: v !== '', ingredientId: v || null })
                    }
                  >
                    <SelectTrigger className="h-9 w-[180px]" aria-label={`Produto correspondente a ${r.rawName}`}>
                      <SelectValue placeholder="Produto no inventário" />
                    </SelectTrigger>
                    <SelectContent>
                      {r.suggestions.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          <span className="flex items-center gap-1.5">
                            <CategoryIcon icon={s.category?.icon} className="size-3.5" /> {s.name}
                          </span>
                        </SelectItem>
                      ))}
                      {r.suggestions.length === 0 && (
                        <SelectItem value="__none" disabled>
                          Sem sugestões
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between gap-3 border-t pt-3">
              <p className="text-sm text-muted-foreground">
                {matchedCount} de {rows.length} com correspondência na base de produtos
              </p>
              <Button onClick={confirmImport} disabled={importing || matchedCount === 0} className="gap-1.5">
                {importing ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {importing ? 'A importar...' : `Importar ${matchedCount} produtos`}
              </Button>
            </div>
          </div>
        )}

        {step === 'done' && importResult && (
          <div className="space-y-4 py-2 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <CheckCircle2 className="size-7" />
            </span>
            <div>
              <p className="text-lg font-bold">{importResult.imported} produtos importados</p>
              <p className="text-sm text-muted-foreground">
                Adicionados ao inventário em <span className="font-medium">{location}</span> e registados no histórico de compras
                {result?.store ? <> ({result.store})</> : null}.
                {importResult.skipped > 0 && ` ${importResult.skipped} ignorados.`}
              </p>
            </div>
            {importResult.errors.length > 0 && (
              <ul className="mx-auto max-w-sm space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                {importResult.errors.map((err, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {err}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={reset} className="gap-1.5">
                <RotateCcw className="size-4" /> Importar outro talão
              </Button>
              <Button onClick={() => onOpenChange(false)}>Concluir</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
