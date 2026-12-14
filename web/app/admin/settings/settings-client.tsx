"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { RiCheckLine } from "@remixicon/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/admin/page-header"
import {
  SIDE_COLOR_SWATCHES,
  SIDE_LABELS,
  isHexColor,
  tableBackground,
  tableTint,
  type RsvpSide,
  type SideColors,
} from "@/lib/side-colors"
import { updateSideColors } from "./actions"

export function SettingsClient({
  initialColors,
  isSuperAdmin,
}: {
  initialColors: SideColors
  isSuperAdmin: boolean
}) {
  const [colors, setColors] = useState(initialColors)
  const [saved, setSaved] = useState(initialColors)
  const [isPending, startTransition] = useTransition()
  const dirty = colors.groom !== saved.groom || colors.bride !== saved.bride

  function save() {
    startTransition(async () => {
      try {
        const result = await updateSideColors(colors)
        setColors(result)
        setSaved(result)
        toast.success("Saved side colours")
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not save colours")
      }
    })
  }

  return (
    <div>
      <PageHeader title="Settings" subtitle="Seating table colours for each side">
        {isSuperAdmin && (
          <>
            <Button variant="outline" onClick={() => setColors(saved)} disabled={!dirty || isPending}>
              Reset
            </Button>
            <Button onClick={save} disabled={!dirty || isPending}>
              {isPending ? "Saving…" : "Save"}
            </Button>
          </>
        )}
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2">
        {(["groom", "bride"] as const).map((side) => (
          <SideColorCard
            key={side}
            side={side}
            value={colors[side]}
            disabled={!isSuperAdmin || isPending}
            onChange={(hex) => setColors((c) => ({ ...c, [side]: hex }))}
          />
        ))}
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Preview</CardTitle>
          <CardDescription>
            How tables look on the seating chart. Colours are always lightened so names stay readable.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6">
          <PreviewTable title="เจ้าบ่าว" background={tableBackground([{ rsvpSide: "groom" }], colors)} />
          <PreviewTable title="เจ้าสาว" background={tableBackground([{ rsvpSide: "bride" }], colors)} />
          <PreviewTable
            title="ทั้งสองฝั่ง"
            background={tableBackground([{ rsvpSide: "groom" }, { rsvpSide: "bride" }], colors)}
          />
          <PreviewTable title="ยังไม่ระบุ" background={undefined} />
        </CardContent>
      </Card>
    </div>
  )
}

function SideColorCard({
  side,
  value,
  disabled,
  onChange,
}: {
  side: RsvpSide
  value: string
  disabled: boolean
  onChange: (hex: string) => void
}) {
  const inputId = `color-${side}`
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span
            className="inline-block size-4 rounded-full border"
            style={{ background: tableTint(value) }}
            aria-hidden
          />
          {SIDE_LABELS[side]}
        </CardTitle>
        <CardDescription>{side === "groom" ? "Groom's side" : "Bride's side"}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SIDE_COLOR_SWATCHES.map((hex) => {
            const active = hex === value.toLowerCase()
            return (
              <Button
                key={hex}
                type="button"
                variant="outline"
                size="icon"
                disabled={disabled}
                onClick={() => onChange(hex)}
                className={`size-8 rounded-full ${active ? "ring-primary ring-2 ring-offset-2" : ""}`}
                style={{ background: hex }}
                aria-label={`Use ${hex}`}
                aria-pressed={active}
              >
                {active && <RiCheckLine className="text-foreground/70" />}
              </Button>
            )
          })}
        </div>
        <div className="flex items-center gap-3">
          <Label htmlFor={inputId} className="shrink-0">
            Custom
          </Label>
          <Input
            id={inputId}
            type="color"
            value={isHexColor(value) ? value : "#ffffff"}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 w-16 cursor-pointer p-1"
          />
          <span className="text-muted-foreground font-mono text-xs">{value}</span>
          {tableTint(value) !== value.toLowerCase() && (
            <span className="text-muted-foreground text-xs">→ shown as {tableTint(value)}</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function PreviewTable({ title, background }: { title: string; background: string | undefined }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 border-gray-300 bg-white p-3 shadow-sm"
        style={background ? { background } : undefined}
      >
        <span className="text-xs font-semibold">โต๊ะ 1</span>
        <span className="text-muted-foreground text-[11px]">สมชาย ใจดี</span>
        <span className="text-muted-foreground text-[11px]">Jane Smith</span>
        <span className="text-muted-foreground text-[11px]">มะลิ (ผู้ติดตาม)</span>
      </div>
      <span className="text-muted-foreground text-xs">{title}</span>
    </div>
  )
}
