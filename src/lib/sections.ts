import {
  BrickWall, Briefcase, Car, CircleHelp, Coffee, Cpu, Droplet, FileText, Fish, FlaskConical, Footprints,
  Gem, Hammer, Microscope, Mountain, Package, Palette, Shield, Shirt, Sofa, Trees, Wheat, type LucideIcon,
} from 'lucide-react'
import type { TradeType } from './trade'

export interface Section { name: string; icon: LucideIcon; color: string }

/** One fixed colour per HS section, in both themes. Always shown next to an icon or a name. */
const SECTIONS: Record<string, Section> = {
  1: { name: 'Live animals & animal products', icon: Fish, color: '#3b82c4' },
  2: { name: 'Vegetable products', icon: Wheat, color: '#7a9a2e' },
  3: { name: 'Animal/vegetable fats & oils', icon: Droplet, color: '#b59424' },
  4: { name: 'Prepared foods, beverages, tobacco', icon: Coffee, color: '#8a5a3c' },
  5: { name: 'Mineral products', icon: Mountain, color: '#5b6b7d' },
  6: { name: 'Chemical products', icon: FlaskConical, color: '#8e5bd0' },
  7: { name: 'Plastics & rubber', icon: Package, color: '#1b98aa' },
  8: { name: 'Hides, leather, handbags', icon: Briefcase, color: '#a8623a' },
  9: { name: 'Wood & wood articles', icon: Trees, color: '#3f7d4f' },
  10: { name: 'Paper, pulp, printed matter', icon: FileText, color: '#8494a3' },
  11: { name: 'Textiles & apparel', icon: Shirt, color: '#d9568f' },
  12: { name: 'Footwear & headgear', icon: Footprints, color: '#b0486a' },
  13: { name: 'Stone, ceramics, glass', icon: BrickWall, color: '#c4694a' },
  14: { name: 'Gold, precious stones & metals', icon: Gem, color: '#e0a100' },
  15: { name: 'Base metals', icon: Hammer, color: '#4f6d8f' },
  16: { name: 'Machinery & electrical equipment', icon: Cpu, color: '#2f6fde' },
  17: { name: 'Transport equipment (vehicles, aircraft)', icon: Car, color: '#d9483b' },
  18: { name: 'Optical, medical instruments, watches', icon: Microscope, color: '#17917a' },
  19: { name: 'Arms & ammunition', icon: Shield, color: '#687548' },
  20: { name: 'Misc. manufactured articles', icon: Sofa, color: '#a873d1' },
  21: { name: 'Works of art & antiques', icon: Palette, color: '#dd7733' },
  991: { name: 'Unspecified', icon: CircleHelp, color: '#929292' },
}
export const sectionInfo = (code: string): Section =>
  SECTIONS[code] ?? { name: `HS section ${code}`, icon: Package, color: '#929292' }

/** Text colour that stays readable on a section fill. */
export function inkOn(hex: string): string {
  const lin = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0533 ? '#ffffff' : '#0b0b0b'
}

export const TABS = [
  { id: 'total', type: 'TTRADE', label: 'Total trade', color: 'var(--flow-total)' },
  { id: 'imports', type: 'IMP', label: 'Imports', color: 'var(--flow-imp)' },
  { id: 'exports', type: 'NOEXP', label: 'Exports', color: 'var(--flow-exp)' },
  { id: 're-exports', type: 'REEXP', label: 'Re-exports', color: 'var(--flow-reexp)' },
] as const satisfies readonly { id: string; type: TradeType; label: string; color: string }[]
export type TabId = (typeof TABS)[number]['id']
export const FLOWS = TABS.slice(1)

/** Shared look for chart axes. */
export const AXIS = { tickLine: false, axisLine: false, tickMargin: 8 } as const
