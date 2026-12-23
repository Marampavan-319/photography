"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

type VariantDropdownProps = {
  label: string;
  value: string;
  choices: string[];
  onChange: (value: string) => void;
  buttonClassName?: string;
};

export function VariantDropdown({
  label,
  value,
  choices,
  onChange,
  buttonClassName = "",
}: VariantDropdownProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(Math.max(0, choices.indexOf(value)));
  const rootRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const selectedIndex = choices.indexOf(value);
    const nextIndex = selectedIndex >= 0 ? selectedIndex : 0;
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  }, [open, value, choices]);

  function choose(index: number) {
    const nextValue = choices[index];
    if (nextValue !== undefined) onChange(nextValue);
    setActiveIndex(index);
    setOpen(false);
  }

  function handleOptionKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowDown") nextIndex = (index + 1) % choices.length;
    else if (event.key === "ArrowUp") nextIndex = (index - 1 + choices.length) % choices.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = choices.length - 1;
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(index);
      return;
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    } else if (event.key === "Tab") {
      setOpen(false);
      return;
    } else {
      return;
    }
    event.preventDefault();
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  }

  return (
    <div ref={rootRef} className="relative w-full min-w-0">
      <button
        type="button"
        aria-label={`Choose ${label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`inline-flex items-center justify-between gap-2 rounded-xl border border-black/10 bg-white text-left text-gray-800 shadow-sm transition-colors hover:border-[#b99a68] hover:bg-[#fffdf8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b3d52]/30 ${buttonClassName}`}
      >
        <span className="min-w-0 truncate font-medium">{value}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#6b3d52] transition-transform duration-150 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      <div
        className={`absolute left-0 right-0 top-full z-[90] mt-2 origin-top rounded-2xl border border-black/5 bg-white py-2 text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.16)] transition-all duration-150 ease-out motion-reduce:transition-none ${open ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-[0.98] opacity-0"}`}
        aria-hidden={!open}
      >
        <div className="px-4 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-gray-500">{label}</div>
        <div role="listbox" aria-label={label}>
          {choices.map((choice, index) => (
            <button
              key={choice}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              role="option"
              aria-selected={value === choice}
              tabIndex={open ? 0 : -1}
              onClick={() => choose(index)}
              onKeyDown={(event) => handleOptionKeyDown(event, index)}
              className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors ${value === choice ? "bg-[#f8f1e5] font-semibold text-[#6b3d52]" : "text-gray-700 hover:bg-gray-100 hover:text-gray-950"} focus-visible:bg-gray-100 focus-visible:outline-none`}
            >
              <span className="min-w-0 truncate">{choice}</span>
              {value === choice && <Check className="h-4 w-4 shrink-0 text-[#6b3d52]" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
