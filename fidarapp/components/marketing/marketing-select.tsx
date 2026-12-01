"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type MarketingSelectOption = {
  value: string;
  label: string;
  meta?: string;
  searchText?: string;
};

type MarketingSelectProps = {
  value: string;
  options: MarketingSelectOption[];
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  onValueChange: (value: string) => void;
};

export function MarketingSelect({
  value,
  options,
  placeholder,
  ariaLabel,
  disabled = false,
  searchable = false,
  searchPlaceholder = "Buscar…",
  onValueChange,
}: MarketingSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const selected = options.find((option) => option.value === value);
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es-MX");
    if (!normalizedQuery) return options;
    return options.filter((option) =>
      `${option.label} ${option.meta ?? ""} ${option.searchText ?? ""}`
        .toLocaleLowerCase("es-MX")
        .includes(normalizedQuery),
    );
  }, [options, query]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      return;
    }
    if (searchable) {
      window.requestAnimationFrame(() => searchInput.current?.focus());
    }
  }

  function handleValueChange(nextValue: string) {
    onValueChange(nextValue);
    setOpen(false);
    setQuery("");
  }

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={ariaLabel}
        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3 text-left text-sm font-semibold text-[#111827] outline-none transition hover:border-slate-300 focus-visible:border-[#E11D48] focus-visible:ring-4 focus-visible:ring-rose-100 disabled:cursor-not-allowed disabled:bg-[#F3F4F6] disabled:text-[#6B7280] data-popup-open:[&_svg]:rotate-180"
      >
        <span className="min-w-0 flex-1 truncate">
          {selected ? selected.label : placeholder}
        </span>
        {selected?.meta && (
          <span className="hidden shrink-0 text-[11px] font-bold text-[#6B7280] sm:inline">
            {selected.meta}
          </span>
        )}
        <ChevronDown className="size-4 shrink-0 text-[#6B7280] transition-transform" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        sideOffset={6}
        positionerClassName="z-[220]"
        className="max-h-none overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-0 text-[#111827] shadow-[0_14px_32px_rgba(15,23,42,0.14)]"
      >
        {searchable && (
          <div className="border-b border-[#E5E7EB] bg-white p-1.5">
            <div className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-2.5">
              <Search className="size-4 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
              <input
                ref={searchInput}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") event.stopPropagation();
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#9CA3AF]"
              />
            </div>
          </div>
        )}

        <div className={`${searchable ? "max-h-[204px]" : "max-h-[252px]"} overflow-y-auto overscroll-contain bg-white p-1.5`}>
          <DropdownMenuRadioGroup value={value} onValueChange={handleValueChange}>
            {filteredOptions.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                className="min-h-11 cursor-pointer rounded-lg px-3 py-2 pr-9 data-checked:bg-rose-50 data-checked:text-[#9F1239] focus:bg-rose-50 focus:text-[#111827]"
              >
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-sm font-semibold">{option.label}</strong>
                  {option.meta && (
                    <small className="mt-0.5 block truncate text-[11px] text-[#6B7280]">
                      {option.meta}
                    </small>
                  )}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>

          {filteredOptions.length === 0 && (
            <p className="px-3 py-5 text-center text-xs font-semibold text-[#6B7280]">
              No se encontraron resultados.
            </p>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
