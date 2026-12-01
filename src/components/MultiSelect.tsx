"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { inputCls } from "./ui";

export type MultiSelectOption<T extends string> = { value: T; label: string };

type Place = { top: number; left: number; width: number; maxHeight: number };

/**
 * A dropdown where each option has a checkbox, so several can be chosen without the room
 * a row of chips takes. The button shows "Any" when nothing is chosen, the option's name
 * when one is, and a count otherwise. The list is drawn outside its parent (a portal) so
 * a folding panel can't cut it off, and closes on Escape, Tab, a click elsewhere, or a
 * scroll or resize.
 */
export function MultiSelect<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: MultiSelectOption<T>[];
  value: T[];
  onChange: (next: T[]) => void;
  className?: string;
}) {
  const id = useId();
  const [place, setPlace] = useState<Place | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const open = place !== null;

  function openList() {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const top = r.bottom + 4;
    setPlace({
      top,
      left: r.left,
      width: Math.max(r.width, 176),
      maxHeight: Math.max(120, window.innerHeight - top - 12),
    });
  }

  function close(returnFocus: boolean) {
    setPlace(null);
    if (returnFocus) button.current?.focus();
  }

  // Focus the first checkbox when the list opens.
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open]);

  // Close when the pointer goes down anywhere else, or the page moves under the list.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!list.current?.contains(target) && !button.current?.contains(target)) setPlace(null);
    };
    const move = (e: Event) => {
      // Scrolling inside the list itself is fine.
      if (e.target instanceof Node && list.current?.contains(e.target)) return;
      setPlace(null);
    };
    document.addEventListener("pointerdown", away);
    window.addEventListener("scroll", move, true);
    window.addEventListener("resize", move);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("scroll", move, true);
      window.removeEventListener("resize", move);
    };
  }, [open]);

  function onListKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      // Hand focus back to the button so Tab carries on from the filter's place in the form.
      close(true);
    }
  }

  const chosen = options.filter((o) => value.includes(o.value));
  const summary =
    chosen.length === 0 ? "Any" : chosen.length === 1 ? chosen[0].label : `${chosen.length} selected`;

  return (
    <div className={className}>
      <span id={`${id}-label`} className="mb-1 block text-xs font-medium text-muted">
        {label}
      </span>
      <button
        ref={button}
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => (open ? close(false) : openList())}
        className={`${inputCls} flex items-center justify-between gap-2 text-left`}
      >
        <span id={`${id}-value`} className={`truncate ${chosen.length === 0 ? "text-muted" : ""}`}>
          {summary}
        </span>
        <svg
          viewBox="0 0 20 20"
          className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 8l5 5 5-5" />
        </svg>
      </button>

      {place &&
        createPortal(
          <div
            ref={list}
            role="group"
            aria-label={label}
            onKeyDown={onListKeyDown}
            style={{ top: place.top, left: place.left, minWidth: place.width, maxHeight: place.maxHeight }}
            className="fixed z-50 overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
          >
            {options.map((o) => (
              <label
                key={o.value}
                className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-surface-2"
              >
                <input
                  type="checkbox"
                  checked={value.includes(o.value)}
                  onChange={() =>
                    onChange(value.includes(o.value) ? value.filter((v) => v !== o.value) : [...value, o.value])
                  }
                  className="size-4 shrink-0 accent-[var(--accent)]"
                />
                <span className="whitespace-nowrap">{o.label}</span>
              </label>
            ))}
            {value.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="mt-1 w-full border-t border-line px-3 py-2 text-left text-xs font-medium text-accent hover:bg-surface-2"
              >
                Clear
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
