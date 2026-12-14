"use client"

import { createContext, useContext } from "react"
import { DEFAULT_SIDE_COLORS, type SideColors } from "@/lib/side-colors"

/** Side colours from /admin/settings, shared by every table and guest on the chart. */
export const SideColorsContext = createContext<SideColors>(DEFAULT_SIDE_COLORS)

export const useSideColors = () => useContext(SideColorsContext)
