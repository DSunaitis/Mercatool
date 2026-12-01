'use client'

// FASE 2.3 — Pop-up de ajuda contextual
// Botão Fechar · Botão Entendi · Checkbox "Não mostrar novamente"
// Persistência: localStorage + Base de Dados (user_preferences)
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Lightbulb } from 'lucide-react'
import type { HelpKey } from '@/lib/types'

interface HelpDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  storageKey: string
  prefKey: HelpKey
  onSavePreference: (key: HelpKey, value: boolean) => void
}

export function HelpDialog({
  open,
  onOpenChange,
  title,
  description,
  storageKey,
  prefKey,
  onSavePreference,
}: HelpDialogProps) {
  const [dontShow, setDontShow] = useState(false)

  function handleEntendi() {
    if (dontShow) {
      try {
        localStorage.setItem(storageKey, '1')
      } catch {
        /* noop */
      }
      onSavePreference(prefKey, false)
    }
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onOpenChange(false)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
            <Lightbulb className="size-5" />
          </div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>
        <label
          htmlFor={`help-dont-show-${prefKey}`}
          className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground"
        >
          <Checkbox
            id={`help-dont-show-${prefKey}`}
            checked={dontShow}
            onCheckedChange={(v) => setDontShow(v === true)}
          />
          Não mostrar novamente
        </label>
        <DialogFooter className="flex-row justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={handleEntendi}>
            Entendi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
