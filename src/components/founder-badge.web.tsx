import { useTheme } from '../theme/provider';
import './founder-badge.css';
import { useReducedMotion } from './motion';

export function FounderBadge({ label }: { label: string }) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  return (
    <span
      className="founder-badge"
      data-testid="founder-position"
      style={{ fontFamily: theme.font }}
    >
      <span className="founder-badge__label">{label}</span>
      {!reduced && (
        <span className="founder-badge__glitch" aria-hidden="true">
          <span className="founder-badge__slice founder-badge__slice--top">
            {label}
          </span>
          <span className="founder-badge__slice founder-badge__slice--bottom">
            {label}
          </span>
        </span>
      )}
    </span>
  );
}
