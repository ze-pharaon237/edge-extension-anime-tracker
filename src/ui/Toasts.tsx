import type { ComponentChildren, JSX } from 'preact';
import { createContext } from 'preact';
import { useCallback, useContext, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

type ToastKind = 'info' | 'success' | 'error';

interface ToastInput {
  readonly kind?: ToastKind;
  readonly message: string;
  readonly action?: { readonly label: string; readonly run: () => void };
  readonly durationMs?: number;
}

interface Toast extends ToastInput {
  readonly id: number;
}

interface ToastApi {
  readonly push: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToasts(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToasts doit être utilisé dans <ToastProvider>.');
  return api;
}

const KIND_CLASS: Record<ToastKind, string> = {
  info: 'border-edge',
  success: 'border-accent',
  error: 'border-danger',
};

export function ToastProvider({ children }: { readonly children: ComponentChildren }): JSX.Element {
  const [toasts, setToasts] = useState<readonly Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);

  const push = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { ...input, id }]);
      setTimeout(() => dismiss(id), input.durationMs ?? (input.action ? 8000 : 4000));
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div class="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            class={`panel panel-hard pointer-events-auto flex items-center gap-3 border-2 py-2 pr-2 pl-4 text-sm ${KIND_CLASS[toast.kind ?? 'info']}`}
          >
            <span>{toast.message}</span>
            {toast.action ? (
              <button
                type="button"
                class="btn btn-sm"
                onClick={() => {
                  toast.action?.run();
                  dismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
            <button type="button" class="btn btn-ghost btn-icon btn-sm" aria-label="Fermer" onClick={() => dismiss(toast.id)}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
