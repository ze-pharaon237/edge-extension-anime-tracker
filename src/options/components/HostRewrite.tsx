import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { call } from '../../shared/bridge';
import { checkHostChange, normalizeHost } from '../../shared/hosts';
import { FORMER_HOSTS } from '../../shared/sites';
import { errorMessage } from '../../shared/text';
import type { HostRewriteReport } from '../../shared/types';
import { ConfirmDialog } from '../../ui/Dialogs';
import { useRequest } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { useToasts } from '../../ui/Toasts';

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}

/** Vérifie la saisie côté page : message d'erreur ou couple de domaines normalisés. */
function parseInput(from: string, to: string): { readonly error: string } | { readonly fromHost: string; readonly toHost: string } {
  const fromHost = normalizeHost(from);
  const toHost = normalizeHost(to);
  if (fromHost === null) return { error: 'Ancien domaine invalide (ex. voir-anime.to).' };
  if (toHost === null) return { error: 'Nouveau domaine invalide (ex. voiranime.cx).' };
  const problem = checkHostChange(fromHost, toHost);
  return problem !== null ? { error: problem } : { fromHost, toHost };
}

/**
 * Réglages → Données : un site ou un lecteur a changé d'adresse.
 * Remplace l'ancien domaine par le nouveau dans les URL enregistrées, pour que les liens de l'historique
 * restent valides et que les épisodes déjà vus ne soient pas recréés en double sous la nouvelle adresse.
 */
export function HostRewrite(): JSX.Element {
  const toasts = useToasts();
  const hosts = useRequest('GET_URL_HOSTS', undefined, []);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [preview, setPreview] = useState<HostRewriteReport | null>(null);
  const [confirming, setConfirming] = useState(false);

  const editFrom = (value: string): void => {
    setFrom(value);
    setPreview(null);
  };
  const editTo = (value: string): void => {
    setTo(value);
    setPreview(null);
  };

  const analyse = async (): Promise<void> => {
    const parsed = parseInput(from, to);
    if ('error' in parsed) {
      toasts.push({ kind: 'error', message: parsed.error });
      return;
    }
    try {
      setPreview(await call('REWRITE_HOSTS', { ...parsed, dryRun: true }));
    } catch (error) {
      setPreview(null);
      toasts.push({ kind: 'error', message: `Analyse impossible : ${errorMessage(error)}` });
    }
  };

  const apply = async (): Promise<void> => {
    setConfirming(false);
    if (!preview) return;
    try {
      const report = await call('REWRITE_HOSTS', { fromHost: preview.fromHost, toHost: preview.toHost, dryRun: false });
      toasts.push({
        kind: 'success',
        message: `${plural(report.changed, 'épisode')} mis à jour${report.merged > 0 ? `, ${plural(report.merged, 'doublon')} fusionné${report.merged > 1 ? 's' : ''}` : ''}.`,
      });
      setPreview(null);
      setFrom('');
      setTo('');
      hosts.reload();
    } catch (error) {
      toasts.push({ kind: 'error', message: `Mise à jour impossible : ${errorMessage(error)}` });
    }
  };

  return (
    <div class="flex flex-col gap-3 border-t border-edge/40 pt-4">
      <div>
        <p class="font-bold">Changer de domaine</p>
        <p class="muted text-[13px]">
          Un site ou un lecteur a changé d’adresse (ex. voir-anime.to → voiranime.cx) : remplace l’ancien domaine dans les épisodes
          enregistrés pour que leurs liens restent valides. Les sous-domaines (www.…) suivent.
        </p>
      </div>

      {FORMER_HOSTS.length > 0 ? (
        <div class="flex flex-wrap items-center gap-2 text-[13px]">
          <span class="muted">Changements connus :</span>
          {FORMER_HOSTS.map((former) => (
            <button
              key={`${former.siteId}:${former.fromHost}`}
              type="button"
              class="chip"
              title={`${former.label} : remplir les deux champs`}
              onClick={() => {
                editFrom(former.fromHost);
                editTo(former.toHost);
              }}
            >
              {former.fromHost} → {former.toHost}
            </button>
          ))}
        </div>
      ) : null}

      {hosts.data && hosts.data.length > 0 ? (
        <div class="flex flex-wrap items-center gap-2 text-[13px]">
          <span class="muted">Domaines enregistrés :</span>
          {hosts.data.map((usage) => (
            <button key={usage.host} type="button" class="chip" aria-pressed={normalizeHost(from) === usage.host} title="Utiliser comme ancien domaine" onClick={() => editFrom(usage.host)}>
              {usage.host} <span class="muted">({usage.episodes})</span>
            </button>
          ))}
        </div>
      ) : null}

      <div class="flex flex-wrap items-center gap-2">
        <input class="field w-56!" placeholder="Ancien domaine" aria-label="Ancien domaine" value={from} onInput={(event) => editFrom(event.currentTarget.value)} autocomplete="off" spellcheck={false} />
        <Icon name="right" size={16} />
        <input
          class="field w-56!"
          placeholder="Nouveau domaine"
          aria-label="Nouveau domaine"
          value={to}
          onInput={(event) => editTo(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void analyse();
          }}
          autocomplete="off"
          spellcheck={false}
        />
        <button type="button" class="btn" disabled={from.trim() === '' || to.trim() === ''} onClick={() => void analyse()}>
          <Icon name="search" size={16} />
          Analyser
        </button>
      </div>

      {preview ? (
        <div class="panel tone flex flex-col gap-3 p-4 text-[13px]">
          <p>
            <b>{preview.fromHost}</b> → <b>{preview.toHost}</b>
          </p>
          {preview.changed === 0 ? (
            <p class="muted">Aucun épisode n’utilise ce domaine ({plural(preview.scanned, 'épisode')} parcourus).</p>
          ) : (
            <p class="muted">
              {plural(preview.changed, 'épisode')} à mettre à jour sur {preview.scanned}, dont {preview.urlsChanged} lien
              {preview.urlsChanged > 1 ? 's' : ''} de page.
              {preview.merged > 0
                ? ` ${plural(preview.merged, 'épisode')} déjà présent${preview.merged > 1 ? 's' : ''} sous la nouvelle adresse ${preview.merged > 1 ? 'seront' : 'sera'} fusionné${preview.merged > 1 ? 's' : ''} (progression conservée).`
                : ''}
            </p>
          )}
          <div class="flex gap-2">
            <button type="button" class="btn btn-primary" disabled={preview.changed === 0} onClick={() => setConfirming(true)}>
              <Icon name="refresh" size={16} />
              Mettre à jour
            </button>
            <button type="button" class="btn" onClick={() => setPreview(null)}>
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirming}
        title="Mettre à jour les adresses ?"
        message={
          preview
            ? `${preview.fromHost} sera remplacé par ${preview.toHost} dans ${plural(preview.changed, 'épisode')}. Pense à exporter une sauvegarde avant.`
            : ''
        }
        confirmLabel="Mettre à jour"
        onConfirm={() => void apply()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
