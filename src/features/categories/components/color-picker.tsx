"use client";

import { Check, Palette } from "lucide-react";
import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { CATEGORY_COLORS, DEFAULT_CATEGORY_COLOR, getColorLabel, isPaletteColor, normalizeHexColor } from "../colors";

import { ColorSwatch } from "./color-swatch";

interface ColorPickerProps {
  /** Valor actual tal y como lo escribe o elige el usuario (se normaliza al validar). */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * Selector de color accesible: grupo de botones de opción nativos (flechas para
 * moverse, Espacio para elegir) con un nombre en español para cada color de la paleta,
 * una opción "Personalizado" con código hexadecimal y selector nativo, y una vista
 * previa con el nombre del color. Sin servicios externos.
 */
export function ColorPicker({ value, onChange, error, disabled }: ColorPickerProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const previewId = `${id}-preview`;
  const normalized = normalizeHexColor(value);
  const [isCustom, setIsCustom] = useState(() => normalized === null || !isPaletteColor(normalized));
  const [customText, setCustomText] = useState(() => (isCustom ? value : ""));
  const previewColor = normalized ?? null;

  function choosePalette(color: string) {
    setIsCustom(false);
    onChange(color);
  }

  function chooseCustom() {
    const initial = customText !== "" ? customText : (normalized ?? DEFAULT_CATEGORY_COLOR);
    setIsCustom(true);
    setCustomText(initial);
    onChange(initial);
  }

  function changeCustom(text: string) {
    setCustomText(text);
    onChange(text);
  }

  const describedBy = [previewId, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={describedBy} disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">Color</legend>
      <div className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((option) => {
          const checked = !isCustom && normalized === option.value;
          return (
            <label key={option.value} className="relative cursor-pointer" title={option.name}>
              <input
                type="radio"
                name={`${id}-color`}
                value={option.value}
                checked={checked}
                onChange={() => choosePalette(option.value)}
                aria-label={option.name}
                className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-full opacity-0"
              />
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full ring-1 ring-foreground/15 ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring/60"
                style={{ backgroundColor: option.value }}
              >
                {checked ? <Check className="size-4 text-white drop-shadow" /> : null}
              </span>
            </label>
          );
        })}
        <label className="relative cursor-pointer" title="Personalizado">
          <input
            type="radio"
            name={`${id}-color`}
            value="custom"
            checked={isCustom}
            onChange={chooseCustom}
            aria-label="Personalizado"
            className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-full opacity-0"
          />
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full border border-dashed border-foreground/40 ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring/60"
          >
            <Palette className="size-4 text-muted-foreground" />
          </span>
        </label>
      </div>

      {isCustom ? (
        <div className="flex items-end gap-2">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor={`${id}-hex`}>Código hexadecimal</Label>
            <Input
              id={`${id}-hex`}
              value={customText}
              onChange={(event) => changeCustom(event.target.value)}
              placeholder="#3b82f6"
              autoComplete="off"
              spellCheck={false}
              maxLength={7}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
          <Label className="sr-only" htmlFor={`${id}-native`}>
            Elegir color personalizado
          </Label>
          <input
            id={`${id}-native`}
            type="color"
            value={normalized ?? DEFAULT_CATEGORY_COLOR}
            onChange={(event) => changeCustom(event.target.value)}
            className="h-8 w-10 cursor-pointer rounded-lg border border-input bg-transparent p-0.5"
          />
        </div>
      ) : null}

      <p id={previewId} className="flex items-center gap-2 text-sm">
        {previewColor ? <ColorSwatch color={previewColor} className="size-5" /> : null}
        <span>{`Vista previa: ${previewColor ? getColorLabel(previewColor) : "sin color válido"}`}</span>
      </p>
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
