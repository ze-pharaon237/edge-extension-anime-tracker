/**
 * Observe le DOM et appelle `onChange` quand `find()` retourne un autre élément.
 * Remplace le polling par setInterval : on réagit aux mutations, et seulement si
 * l'élément courant a disparu du document (chemin rapide : aucun travail sinon).
 */
export function watchElement<T extends Element>(
  find: () => T | null,
  onChange: (element: T | null) => void,
): () => void {
  let current: T | null = null;
  let scheduled = false;

  const check = (): void => {
    scheduled = false;
    if (current?.isConnected) return;
    const next = find();
    if (next !== current) {
      current = next;
      onChange(next);
    }
  };

  const schedule = (): void => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(check);
  };

  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  check();

  return () => observer.disconnect();
}

/**
 * Appelle `run` à chaque mutation du DOM (regroupées en un seul appel par lot de mutations),
 * ainsi qu'une fois au démarrage. Utilisé par la page pour détecter changement d'épisode ou d'iframe.
 */
export function onDomChange(run: () => void): () => void {
  let scheduled = false;
  const schedule = (): void => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      run();
    });
  };

  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'selected'],
  });
  run();

  return () => observer.disconnect();
}
