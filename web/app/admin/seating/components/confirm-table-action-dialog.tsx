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
import type { WeddingTableDto } from "../types"

export type TableAction = "clear" | "delete"

interface ConfirmTableActionDialogProps {
  open: boolean
  action: TableAction
  table: WeddingTableDto | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmTableActionDialog({
  open,
  action,
  table,
  onCancel,
  onConfirm,
}: ConfirmTableActionDialogProps) {
  const guests = table?.guests.length ?? 0
  const isDelete = action === "delete"

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isDelete ? "Delete table" : "Clear table"}</DialogTitle>
          <DialogDescription>
            {isDelete ? (
              <>
                Delete &quot;{table?.name}&quot;?
                {guests > 0 &&
                  ` ${guests} guest${guests === 1 ? "" : "s"} will move back to Unassigned.`}{" "}
                This cannot be undone.
              </>
            ) : (
              <>
                Remove all {guests} guest{guests === 1 ? "" : "s"} from &quot;
                {table?.name}&quot;? They will move back to Unassigned.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {isDelete ? "Delete" : "Clear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
