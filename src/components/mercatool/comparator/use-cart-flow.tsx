'use client'

// FASE 2.3 — Fluxo "Adicionar ao Carrinho"
// Na primeira utilização mostra o pop-up "Carrinho Inteligente" antes de executar.
import { useRef, useState } from 'react'
import { api } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { CartDialog } from './cart-dialog'
import { HelpDialog } from './help-dialog'
import type { CartItemPayload, CartResultDTO, HelpKey } from '@/lib/types'

interface CartPayload {
  marketId: string
  items: CartItemPayload[]
  estimatedTotal?: number
}

interface CartFlowOptions {
  householdId: string | null
  showHelp: boolean
  saveHelp: (key: HelpKey, value: boolean) => void
}

export function useCartFlow({ householdId, showHelp, saveHelp }: CartFlowOptions) {
  const [helpOpen, setHelpOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [cartLoading, setCartLoading] = useState(false)
  const [cartResult, setCartResult] = useState<CartResultDTO | null>(null)
  const pendingRef = useRef<CartPayload | null>(null)
  const helpedThisSession = useRef(false)

  async function execute(payload: CartPayload) {
    if (!householdId) return
    setCartLoading(true)
    setCartOpen(true)
    try {
      const res = await api.post<CartResultDTO>('/api/cart', {
        householdId,
        marketId: payload.marketId,
        items: payload.items,
        estimatedTotal: payload.estimatedTotal,
      })
      setCartResult(res)
    } catch (err) {
      setCartOpen(false)
      toast({
        title: 'Erro no carrinho',
        description: err instanceof Error ? err.message : 'Não foi possível criar o carrinho.',
        variant: 'destructive',
      })
    } finally {
      setCartLoading(false)
    }
  }

  function runCart(payload: CartPayload) {
    if (showHelp && !helpedThisSession.current) {
      pendingRef.current = payload
      helpedThisSession.current = true
      setHelpOpen(true)
      return
    }
    void execute(payload)
  }

  function handleHelpClosed() {
    setHelpOpen(false)
    const pending = pendingRef.current
    pendingRef.current = null
    if (pending) void execute(pending)
  }

  const dialogs = (
    <>
      <HelpDialog
        open={helpOpen}
        onOpenChange={(o) => {
          if (!o) handleHelpClosed()
        }}
        title="Carrinho Inteligente"
        description="Adicione automaticamente produtos ao carrinho online dos mercados suportados ou gere listas organizadas para compras presenciais."
        storageKey="mercatool.help.cart"
        prefKey="showCartHelp"
        onSavePreference={saveHelp}
      />
      <CartDialog open={cartOpen} onOpenChange={setCartOpen} result={cartResult} loading={cartLoading} />
    </>
  )

  return { runCart, dialogs }
}
