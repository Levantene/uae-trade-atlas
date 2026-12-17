import { Check, ChevronsUpDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface Option { value: string; label: string; icon: ReactNode; hint?: string; keywords?: string[] }

/** Plain substring search; names that start with the query come first. */
function matches(_value: string, query: string, keywords: string[] = []) {
  const q = query.trim().toLowerCase()
  const [label = '', ...codes] = keywords.map((k) => k.toLowerCase())
  if (label.startsWith(q) || codes.includes(q)) return 1
  return label.includes(q) ? 0.5 : 0
}

export function Combobox({ value, options, onChange, label, placeholder, trigger, className, modal }: {
  value: string | null; options: Option[]; onChange: (v: string) => void
  label: string; placeholder: string; trigger?: ReactNode; className?: string
  /** Needed inside a Sheet, where outside scrolling is locked. */
  modal?: boolean
}) {
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  return (
    <Popover open={open} onOpenChange={setOpen} modal={modal}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} aria-label={selected ? `${label}: ${selected.label}` : label}
          className={cn('h-9 min-w-0 justify-start bg-card font-normal', className)}>
          {trigger ?? <>{selected?.icon}<span className="truncate">{selected?.label}</span></>}
          <ChevronsUpDown className="ml-auto opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <Command filter={matches}>
          <CommandInput placeholder={placeholder} aria-label={placeholder} />
          <CommandList>
            <CommandEmpty>No match found.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem key={o.value} value={o.value} keywords={[o.label, ...(o.keywords ?? [])]}
                  onSelect={() => { setOpen(false); onChange(o.value) }} className="[&>svg:last-child]:hidden">
                  {o.icon}
                  <span className="truncate">{o.label}</span>
                  <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-2 text-xs text-muted-foreground tabular-nums">
                    {o.hint}
                    {o.value === value && <Check aria-label="Selected" className="size-3.5" />}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
