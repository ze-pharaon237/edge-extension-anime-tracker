import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

interface DialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly class?: string;
  readonly label: string;
  readonly children: ComponentChildren;
}

/** <dialog> natif : focus piégé, Échap, fond inerte. Un clic sur le fond ferme. */
function NativeDialog({ open, onClose, class: className = '', label, children }: DialogProps): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onNativeClose = (): void => closeRef.current();
    const onBackdropClick = (event: MouseEvent): void => {
      if (event.target === dialog) dialog.close();
    };
    dialog.addEventListener('close', onNativeClose);
    dialog.addEventListener('click', onBackdropClick);
    return () => {
      dialog.removeEventListener('close', onNativeClose);
      dialog.removeEventListener('click', onBackdropClick);
    };
  }, []);

  return (
    <dialog ref={ref} class={className} aria-label={label}>
      {open ? children : null}
    </dialog>
  );
}

interface SheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly children: ComponentChildren;
  readonly footer?: ComponentChildren;
}

/** Panneau latéral droit (filtres, fiche d'un anime). */
export function Sheet({ open, onClose, title, children, footer }: SheetProps): JSX.Element {
  return (
    <NativeDialog open={open} onClose={onClose} class="sheet" label={title}>
      <div class="flex h-screen flex-col">
        <header class="flex items-center justify-between gap-3 border-b-2 border-edge px-5 py-3">
          <h2 class="stamp truncate text-lg">{title}</h2>
          <button type="button" class="btn btn-ghost btn-icon" aria-label="Fermer" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div class="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? <footer class="border-t-2 border-edge px-5 py-3">{footer}</footer> : null}
      </div>
    </NativeDialog>
  );
}

interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  /** Si défini, l'utilisateur doit recopier ce mot pour confirmer (actions destructrices). */
  readonly requireText?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  requireText,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): JSX.Element {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  const canConfirm = requireText === undefined || typed.trim() === requireText;

  return (
    <NativeDialog open={open} onClose={onCancel} class="modal" label={title}>
      <div class="p-5">
        <h2 class="stamp mb-2 text-lg">{title}</h2>
        <p class="muted mb-4">{message}</p>
        {requireText !== undefined ? (
          <label class="mb-4 block text-sm">
            <span class="mb-1 block">
              Tape <b>{requireText}</b> pour confirmer
            </span>
            <input class="field" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} autocomplete="off" />
          </label>
        ) : null}
        <div class="flex justify-end gap-2">
          <button type="button" class="btn" onClick={onCancel}>
            Annuler
          </button>
          <button type="button" class="btn btn-danger" disabled={!canConfirm} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </NativeDialog>
  );
}
