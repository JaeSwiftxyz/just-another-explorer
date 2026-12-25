import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  label: string;
  onClose: () => void;
  /** left and right arrow keys */
  onStep?: (by: 1 | -1) => void;
  children: ReactNode;
}

/** A native dialog over the whole window: the browser handles focus, Escape and the page behind it. */
export default function FullScreen({ label, onClose, onStep, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    // start on the dialog itself, so no button lights up as if it had been chosen
    ref.current?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      className="full"
      tabIndex={-1}
      aria-label={label}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') onStep?.(1);
        if (event.key === 'ArrowLeft') onStep?.(-1);
      }}
    >
      {children}
      <button type="button" className="button icon full-close" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </dialog>
  );
}
