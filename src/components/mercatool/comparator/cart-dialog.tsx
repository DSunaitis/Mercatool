'use client'

// FASE 2.3 — Diálogo de resultado do carrinho inteligente
// mode api: carrinho criado automaticamente no mercado (login ativo)
// mode manual: lista estruturada para adição presencial/manual
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { CheckCircle2, Copy, ExternalLink, LoaderCircle, ShoppingCart } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import type { CartResultDTO } from '@/lib/types'

interface CartDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  result: CartResultDTO | null
  loading: boolean
}

export function CartDialog({ open, onOpenChange, result, loading }: CartDialogProps) {
  async function copyList() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.listText)
      toast({ title: 'Lista copiada', description: 'A lista estruturada está na área de transferência.' })
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'Copie manualmente a lista apresentada.' })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {loading ? (
          <div className="space-y-3 py-2">
            <DialogTitle className="text-base">A preparar carrinho...</DialogTitle>
            <DialogDescription className="sr-only">
              A comunicar com o mercado selecionado.
            </DialogDescription>
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : result ? (
          <>
            <DialogHeader>
              <div
                className={`mb-1 flex size-10 items-center justify-center rounded-full ${
                  result.mode === 'api'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                }`}
              >
                {result.mode === 'api' ? (
                  <CheckCircle2 className="size-5" />
                ) : (
                  <ShoppingCart className="size-5" />
                )}
              </div>
              <DialogTitle>
                {result.mode === 'api'
                  ? `Carrinho criado no ${result.marketName}`
                  : `${result.marketName} — lista preparada`}
              </DialogTitle>
              <DialogDescription>
                {result.mode === 'api'
                  ? `Carrinho automático com ${result.itemCount} ${result.itemCount === 1 ? 'artigo' : 'artigos'} criado com sucesso (ref. ${result.cartRef}).`
                  : 'Este mercado ainda não tem ligação ativa. Foi gerada uma lista estruturada para adicionar manualmente no site ou na loja.'}
              </DialogDescription>
            </DialogHeader>

            <ScrollArea className="max-h-44 rounded-lg border bg-muted/30 p-3">
              <pre className="whitespace-pre-wrap font-sans text-sm">{result.listText}</pre>
            </ScrollArea>
            <Separator />
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {result.itemCount} {result.itemCount === 1 ? 'artigo' : 'artigos'}
              </span>
              {result.estimatedTotal > 0 && (
                <span className="font-semibold">
                  ≈ {result.estimatedTotal.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}€
                </span>
              )}
            </div>

            <DialogFooter className="flex-row flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={copyList}>
                <Copy className="size-4" /> Copiar lista
              </Button>
              {result.website && (
                <Button
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => window.open(result.cartUrl ?? result.website ?? undefined, '_blank', 'noopener')}
                >
                  <ExternalLink className="size-4" />
                  {result.mode === 'api' ? 'Ver carrinho' : 'Abrir site'}
                </Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" /> A preparar carrinho...
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
