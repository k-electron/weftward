import { useState } from 'preact/hooks';
import { audio } from '../../app/store.ts';

interface Props {
  label: string;
  /** Shown after the first press. */
  confirm: string;
  onConfirm: () => void;
  class?: string;
  disabled?: boolean;
}

/** Needs a second press. Moving away puts it back. */
export function ConfirmButton({ label, confirm, onConfirm, class: extra, disabled }: Props) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      class={`btn ${extra ?? ''} ${armed ? 'is-armed' : ''}`}
      data-nav
      disabled={disabled}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (armed) onConfirm();
        else audio.value?.ui('choose');
        setArmed(!armed);
      }}
    >
      <span aria-live="polite">{armed ? confirm : label}</span>
    </button>
  );
}
