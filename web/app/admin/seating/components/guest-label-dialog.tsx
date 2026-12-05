"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Same limit as the API (SeatingService.MaxLabelLength). */
export const MAX_LABEL_LENGTH = 100

interface LabelledGuest {
  id: number
  name: string
  label: string | null
}

/** Sets the real name shown for a guest; the generated name stays as is. */
export function GuestLabelDialog<G extends LabelledGuest>({
  guest,
  pending,
  onClose,
  onSave,
}: {
  guest: G | null
  pending: boolean
  onClose: () => void
  onSave: (guest: G, label: string) => void
}) {
  return (
    <Dialog open={guest !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {guest && (
          // keyed so the input resets to this guest's label each time it opens
          <form
            key={guest.id}
            onSubmit={(e) => {
              e.preventDefault()
              onSave(
                guest,
                String(new FormData(e.currentTarget).get("label") ?? "")
              )
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Real name</DialogTitle>
              <DialogDescription>
                Shown instead of “{guest.name}”. The original name is kept
                underneath. Guests can find their table by this name too.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="guest-label">Name</Label>
              <Input
                id="guest-label"
                name="label"
                defaultValue={guest.label ?? ""}
                maxLength={MAX_LABEL_LENGTH}
                placeholder="e.g. พี่อ้อม"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
