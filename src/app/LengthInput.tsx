// A length to type: a number of centimetres, or feet and inches when the app shows those.
import { useEffect, useState } from 'react';
import { parseLength, small, units } from './units';

interface Props {
  label: string;
  cm: number;
  min: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  title?: string;
  onCm: (cm: number) => void;
}

export function LengthInput({ label, cm, min, max = Infinity, step = 1, disabled, title, onCm }: Props) {
  const imperial = units() === 'imperial';
  const [draft, setDraft] = useState<string | null>(null);
  // Changed from elsewhere (undo, a drag on the plan): show that.
  useEffect(() => setDraft(null), [cm]);
  const keep = (v: number) => onCm(Math.min(max, Math.max(min, v)));
  if (!imperial)
    return (
      <span className="input-unit">
        <input
          className="text-input num"
          type="number"
          aria-label={label}
          min={min}
          max={Number.isFinite(max) ? max : undefined}
          step={step}
          value={draft ?? Math.round(cm * 10) / 10}
          disabled={disabled}
          title={title}
          onChange={(e) => {
            // Followed live once it's a length that fits; "2" on the way to "240" is left alone.
            const v = Number(e.target.value);
            setDraft(e.target.value);
            if (e.target.value && v >= min && v <= max) onCm(v);
          }}
          onBlur={() => {
            if (draft != null && draft !== '' && Number.isFinite(Number(draft))) keep(Number(draft));
            setDraft(null);
          }}
        />
        <span className="unit">cm</span>
      </span>
    );
  const commit = () => {
    const v = draft == null ? null : parseLength(draft);
    setDraft(null);
    if (v != null) keep(v);
  };
  return (
    <span className="input-unit">
      <input
        className="text-input num"
        aria-label={label}
        value={draft ?? small(cm)}
        disabled={disabled}
        title={title ?? `Feet and inches, e.g. 6'3" or 75". A plain number is feet.`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </span>
  );
}
