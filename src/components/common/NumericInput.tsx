import React, { useState, useEffect, useRef } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | '' | null | undefined;
  onValueChange: (value: number) => void;
  /** Called when the user clears the input completely (defaults to emitting fallbackValue on blur). */
  allowEmpty?: boolean;
  /** Value committed on blur when the field is left empty (defaults to min ?? 0). */
  emptyFallback?: number;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
}

/**
 * Drop-in numeric input that fixes the React controlled `type="number"` bug where
 * pressing Backspace snaps the field to `0` and leaves unintended leading zeros.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onValueChange,
  allowEmpty = false,
  emptyFallback,
  allowDecimal = false,
  min,
  max,
  onFocus,
  onBlur,
  ...rest
}) => {
  const formatProp = (v: number | '' | null | undefined): string => {
    if (v === '' || v === null || v === undefined || Number.isNaN(Number(v))) return '';
    return String(v);
  };

  const [draft, setDraft] = useState<string>(() => formatProp(value));
  const focusedRef = useRef(false);

  // Sync external updates only when not actively editing so Backspace never snaps to 0
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(formatProp(value));
    }
  }, [value]);

  const sanitize = (raw: string): string => {
    let s = allowDecimal ? raw.replace(/[^0-9.]/g, '') : raw.replace(/[^0-9]/g, '');
    if (allowDecimal) {
      const dotIdx = s.indexOf('.');
      if (dotIdx !== -1) {
        s = s.slice(0, dotIdx + 1) + s.slice(dotIdx + 1).replace(/\./g, '');
      }
    }
    // Strip unintended leading zeros: "05" -> "5", "00" -> "0", keep "0.5" / "0."
    if (allowDecimal) {
      s = s.replace(/^0+(?=\d)/, '');
      if (s.startsWith('.')) s = '0' + s;
    } else {
      s = s.replace(/^0+(?=\d)/, '');
    }
    return s;
  };

  const clamp = (n: number): number => {
    let out = n;
    if (typeof min === 'number' && !Number.isNaN(min) && out < min) out = min;
    if (typeof max === 'number' && !Number.isNaN(max) && out > max) out = max;
    return out;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = sanitize(e.target.value);
    setDraft(clean);

    if (clean === '' || clean === '.') {
      if (allowEmpty) onValueChange(0);
      return;
    }

    const parsed = allowDecimal ? parseFloat(clean) : parseInt(clean, 10);
    if (!Number.isNaN(parsed)) {
      onValueChange(typeof max === 'number' && parsed > max ? max : parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = false;
    if (draft === '' || draft === '.') {
      const fallback = emptyFallback !== undefined ? emptyFallback : (typeof min === 'number' ? min : 0);
      setDraft(allowEmpty ? '' : String(fallback));
      onValueChange(fallback);
    } else {
      const parsed = allowDecimal ? parseFloat(draft) : parseInt(draft, 10);
      const finalVal = Number.isNaN(parsed)
        ? (emptyFallback !== undefined ? emptyFallback : (typeof min === 'number' ? min : 0))
        : clamp(parsed);
      setDraft(String(finalVal));
      onValueChange(finalVal);
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
};
