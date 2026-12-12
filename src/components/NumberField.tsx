import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { formatMeasure, formatPlain, parseMeasure, parseNumber } from '../lib/units';

export function NumberField({
  label,
  value,
  kind,
  min,
  onCommit,
}: {
  label: string;
  /** Millimeters for lengths, degrees for angles. */
  value: number;
  kind: 'length' | 'angle';
  min?: number;
  onCommit: (next: number) => void;
}) {
  const unit = useStore((state) => state.project.unit);
  const display = kind === 'angle' ? formatPlain(value) : formatMeasure(value, unit);
  const [text, setText] = useState(display);
  const sent = useRef(false);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(display);
  }, [display]);

  function commit(): boolean {
    if (sent.current) return true;
    const parsed = kind === 'angle' ? parseNumber(text) : parseMeasure(text, unit);
    if (parsed == null) return false;
    const next = min == null ? parsed : Math.max(min, parsed);
    sent.current = true;
    if (Math.abs(next - value) >= 5e-7) onCommit(next);
    setText(kind === 'angle' ? formatPlain(next) : formatMeasure(next, unit));
    return true;
  }

  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-box">
        <input
          aria-label={label}
          inputMode="decimal"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onFocus={() => {
            focused.current = true;
            sent.current = false;
          }}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            focused.current = false;
            if (!commit()) setText(display);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
              event.currentTarget.blur();
            }
          }}
        />
        <span className="suffix">{kind === 'angle' ? '°' : unit}</span>
      </span>
    </label>
  );
}
