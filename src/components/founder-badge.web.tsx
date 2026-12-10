import { useState } from 'react';
import { useTheme } from '../theme/provider';
import './founder-badge.css';

export function FounderBadge({ label }: { label: string }) {
  const { theme } = useTheme();
  const [playthrough, setPlaythrough] = useState(0);
  return (
    <span
      className="founder-badge"
      data-testid="founder-position"
      style={{ fontFamily: theme.font }}
      onPointerEnter={(event) => {
        if (
          event.pointerType === 'mouse' &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        )
          setPlaythrough((value) => value + 1);
      }}
    >
      <span className="founder-badge__label">{label}</span>
      <span
        key={playthrough}
        className="founder-badge__glitch"
        aria-hidden="true"
      >
        <span className="founder-badge__slice founder-badge__slice--top">
          {label}
        </span>
        <span className="founder-badge__slice founder-badge__slice--bottom">
          {label}
        </span>
      </span>
    </span>
  );
}
