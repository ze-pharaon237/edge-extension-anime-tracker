import type { ComponentChildren, JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { call } from '../../shared/bridge';
import { FORMER_HOSTS } from '../../shared/sites';
import { timestampForFilename } from '../../shared/format';
import { errorMessage } from '../../shared/text';
import type { ImportMode, ImportReport, Settings, ThemePreference } from '../../shared/types';
import { ConfirmDialog } from '../../ui/Dialogs';
import { useRefreshOnFocus, useRequest } from '../../ui/hooks';
import { Icon } from '../../ui/icons';
import { useToasts } from '../../ui/Toasts';
import { HostRewrite } from '../components/HostRewrite';

interface SettingsPageProps {
  readonly settings: Settings;
  readonly update: (patch: Partial<Settings>) => Promise<void>;
}

function Block({ title, description, children }: { readonly title: string; readonly description?: string; readonly children: ComponentChildren }): JSX.Element {
  return (
    <section class="panel p-5">
      <h2 class="stamp text-lg">{title}</h2>
      {description ? <p class="muted mt-1 mb-4 text-[13px]">{description}</p> : <div class="mb-4" />}
      <div class="flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { readonly label: string; readonly hint?: string; readonly children: ComponentChildren }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0 flex-1">
        <p class="font-bold">{label}</p>
        {hint ? <p class="muted text-[13px]">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, label, onChange }: { readonly checked: boolean; readonly label: string; readonly onChange: (value: boolean) => void }): JSX.Element {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} class="chip min-w-20 justify-center" data-active={checked ? 'true' : 'false'} onClick={() => onChange(!checked)}>
      {checked ? 'Activé' : 'Désactivé'}
    </button>
  );
}

interface NumberSettingProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly unit: string;
  readonly onCommit: (value: number) => void;
}

/** Champ numérique validé à la sortie du champ (évite d'enregistrer des valeurs intermédiaires). */
function NumberSetting({ label, value, min, max, step = 1, unit, onCommit }: NumberSettingProps): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (): void => {
    if (draft === null) return;
    const parsed = Number(draft);
    setDraft(null);
    if (Number.isFinite(parsed)) onCommit(Math.min(max, Math.max(min, parsed)));
  };
  return (
    <div class="flex items-center gap-2">
      <input
        class="field w-24!"
        type="number"
        min={min}
        max={max}
        step={step}
        aria-label={label}
        value={draft ?? value}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
      <span class="muted w-12 text-[13px]">{unit}</span>
    </div>
  );
}

const THEMES: readonly { readonly value: ThemePreference; readonly label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'dark', label: 'Sombre' },
  { value: 'light', label: 'Clair' },
];

function downloadJson(filename: string, content: unknown): void {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Anciennes adresses des sites déclarés (sites.ts → formerHosts) : correction des onglets restés dessus. */
function FormerUrlsBlock({ enabled, save }: { readonly enabled: boolean; readonly save: (patch: Partial<Settings>) => Promise<void> }): JSX.Element {
  const toasts = useToasts();
  const openTabs = useRequest('FIX_FORMER_TABS', { dryRun: true }, []);
  useRefreshOnFocus(openTabs.reload);
  const count = openTabs.data?.tabs ?? 0;

  const fixTabs = async (): Promise<void> => {
    try {
      const { tabs, failed } = await call('FIX_FORMER_TABS', { dryRun: false });
      toasts.push({
        kind: failed > 0 ? 'error' : 'success',
        message: `${tabs} onglet${tabs > 1 ? 's' : ''} corrigé${tabs > 1 ? 's' : ''}${failed > 0 ? `, ${failed} en échec` : ''}.`,
      });
    } catch (error) {
      toasts.push({ kind: 'error', message: `Correction impossible : ${errorMessage(error)}` });
    }
    openTabs.reload();
  };

  return (
    <Block title="Anciennes adresses" description="Quand un site suivi change d’adresse, les onglets restés sur l’ancienne sont envoyés sur la nouvelle. Seuls les sites déclarés par l’extension sont concernés.">
      <ul class="flex flex-col gap-1 text-[13px]">
        {FORMER_HOSTS.map((former) => (
          <li key={`${former.siteId}:${former.fromHost}`}>
            <b>{former.label}</b> : {former.fromHost} → {former.toHost}
          </li>
        ))}
      </ul>
      <Row label="Correction automatique" hint="Un onglet qui s’ouvre sur une ancienne adresse (espace de travail, onglet restauré, favori) est redirigé vers la nouvelle.">
        <Switch checked={enabled} label="Correction automatique" onChange={(value) => void save({ fixFormerUrls: value })} />
      </Row>
      <Row
        label="Onglets déjà ouverts"
        hint={count === 0 ? 'Aucun onglet ouvert sur une ancienne adresse.' : `${count} onglet${count > 1 ? 's' : ''} ouvert${count > 1 ? 's' : ''} sur une ancienne adresse.`}
      >
        <button type="button" class="btn" disabled={count === 0} onClick={() => void fixTabs()}>
          <Icon name="refresh" size={16} />
          Corriger les onglets
        </button>
      </Row>
    </Block>
  );
}

export function SettingsPage({ settings, update }: SettingsPageProps): JSX.Element {
  const toasts = useToasts();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<{ readonly name: string; readonly json: string } | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [preview, setPreview] = useState<ImportReport | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const save = async (patch: Partial<Settings>): Promise<void> => {
    try {
      await update(patch);
    } catch (error) {
      toasts.push({ kind: 'error', message: `Réglage non enregistré : ${errorMessage(error)}` });
    }
  };

  const exportData = async (): Promise<void> => {
    try {
      const file = await call('EXPORT_EPISODES');
      downloadJson(`animetracker_${timestampForFilename()}.json`, file);
      toasts.push({ kind: 'success', message: `${file.episodes.length} épisodes exportés.` });
    } catch (error) {
      toasts.push({ kind: 'error', message: `Export impossible : ${errorMessage(error)}` });
    }
  };

  const analyse = async (json: string, mode: ImportMode): Promise<void> => {
    try {
      setPreview(await call('IMPORT_EPISODES', { json, mode, dryRun: true }));
    } catch (error) {
      setPreview(null);
      toasts.push({ kind: 'error', message: `Analyse impossible : ${errorMessage(error)}` });
    }
  };

  const onFileChosen = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    const json = await file.text();
    setPendingFile({ name: file.name, json });
    await analyse(json, importMode);
  };

  const changeMode = (mode: ImportMode): void => {
    setImportMode(mode);
    if (pendingFile) void analyse(pendingFile.json, mode);
  };

  const cancelImport = (): void => {
    setPendingFile(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const runImport = async (): Promise<void> => {
    if (!pendingFile) return;
    try {
      const report = await call('IMPORT_EPISODES', { json: pendingFile.json, mode: importMode, dryRun: false });
      toasts.push({ kind: 'success', message: `Import terminé : ${report.inserted} ajouté(s), ${report.updated} mis à jour, ${report.skipped} inchangé(s).` });
      cancelImport();
    } catch (error) {
      toasts.push({ kind: 'error', message: `Import impossible : ${errorMessage(error)}` });
    }
  };

  const clearAll = async (): Promise<void> => {
    setConfirmClear(false);
    try {
      const { deleted } = await call('CLEAR_EPISODES');
      toasts.push({ kind: 'success', message: `${deleted} épisodes supprimés.` });
    } catch (error) {
      toasts.push({ kind: 'error', message: `Suppression impossible : ${errorMessage(error)}` });
    }
  };

  return (
    <div class="mx-auto flex max-w-3xl flex-col gap-6 px-8 py-6">
      <h1 class="stamp text-2xl">Réglages</h1>

      <Block title="Suivi" description="Ce que l’extension enregistre pendant que tu regardes.">
        <Row label="Suivi actif" hint="Désactivé, plus aucune progression n’est enregistrée.">
          <Switch checked={settings.trackingEnabled} label="Suivi actif" onChange={(value) => void save({ trackingEnabled: value })} />
        </Row>
        <Row label="Enregistrer après" hint="Un épisode regardé moins longtemps n’est pas conservé.">
          <NumberSetting label="Minutes avant enregistrement" value={Math.round(settings.minProgressSeconds / 60)} min={0} max={60} unit="min" onCommit={(value) => void save({ minProgressSeconds: value * 60 })} />
        </Row>
        <Row label="Fréquence d’enregistrement" hint="Délai minimal entre deux enregistrements pendant la lecture. Rien n’est envoyé en pause.">
          <NumberSetting label="Secondes entre deux enregistrements" value={Math.round(settings.reportIntervalMs / 1000)} min={1} max={60} unit="s" onCommit={(value) => void save({ reportIntervalMs: value * 1000 })} />
        </Row>
        <Row label="Épisode terminé à partir de" hint="Part de la durée à atteindre pour compter l’épisode comme terminé.">
          <NumberSetting label="Pourcentage pour terminer" value={Math.round(settings.completionRatio * 100)} min={50} max={100} unit="%" onCommit={(value) => void save({ completionRatio: value / 100 })} />
        </Row>
      </Block>

      <Block title="Apparence">
        <Row label="Thème">
          <div class="seg" role="group" aria-label="Thème">
            {THEMES.map((theme) => (
              <button key={theme.value} type="button" aria-pressed={settings.theme === theme.value} onClick={() => void save({ theme: theme.value })}>
                {theme.label}
              </button>
            ))}
          </div>
        </Row>
      </Block>

      {FORMER_HOSTS.length > 0 ? <FormerUrlsBlock enabled={settings.fixFormerUrls} save={save} /> : null}

      <Block title="Diagnostic" description="Le journal centralise les logs de tous les contextes de l’extension.">
        <Row label="Journal détaillé (debug)" hint="Enregistre chaque étape du suivi. À activer pour comprendre un problème, puis à couper.">
          <Switch checked={settings.debug} label="Journal détaillé" onChange={(value) => void save({ debug: value })} />
        </Row>
        <a class="btn w-fit" href="#/logs">
          <Icon name="terminal" size={16} />
          Ouvrir le journal
        </a>
      </Block>

      <Block title="Données" description="Tout reste sur cet ordinateur. Exporte régulièrement une sauvegarde.">
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn" onClick={() => void exportData()}>
            <Icon name="download" size={16} />
            Exporter en JSON
          </button>
          <button type="button" class="btn" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={16} />
            Importer un fichier
          </button>
          <input ref={fileInput} type="file" accept="application/json,.json" class="hidden" onChange={(event) => void onFileChosen(event.currentTarget.files?.[0])} />
        </div>

        {pendingFile ? (
          <div class="panel tone flex flex-col gap-3 p-4">
            <p class="font-bold">{pendingFile.name}</p>
            <div class="seg w-fit" role="group" aria-label="Mode d’import">
              <button type="button" aria-pressed={importMode === 'merge'} onClick={() => changeMode('merge')}>
                Fusionner
              </button>
              <button type="button" aria-pressed={importMode === 'replace'} onClick={() => changeMode('replace')}>
                Remplacer
              </button>
            </div>
            {preview ? (
              <div class="text-[13px]">
                <p>
                  {preview.valid} épisode{preview.valid > 1 ? 's' : ''} valide{preview.valid > 1 ? 's' : ''}
                  {preview.invalid > 0 ? `, ${preview.invalid} ignoré${preview.invalid > 1 ? 's' : ''}` : ''}.
                </p>
                <p class="muted">
                  {importMode === 'replace'
                    ? `La base actuelle sera remplacée par ${preview.inserted} épisode${preview.inserted > 1 ? 's' : ''}.`
                    : `${preview.inserted} à ajouter, ${preview.updated} à mettre à jour, ${preview.skipped} déjà à jour.`}
                </p>
                {preview.errors.length > 0 ? (
                  <ul class="mt-2 list-disc pl-5 text-danger">
                    {preview.errors.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <div class="flex gap-2">
              <button type="button" class="btn btn-primary" disabled={!preview || preview.valid === 0} onClick={() => void runImport()}>
                Importer
              </button>
              <button type="button" class="btn" onClick={cancelImport}>
                Annuler
              </button>
            </div>
          </div>
        ) : null}

        <HostRewrite />

        <div class="border-t border-edge/40 pt-4">
          <Row label="Vider la base" hint="Supprime tous les épisodes enregistrés. Aucune annulation possible.">
            <button type="button" class="btn btn-danger" onClick={() => setConfirmClear(true)}>
              <Icon name="trash" size={16} />
              Vider la base
            </button>
          </Row>
        </div>
      </Block>

      <ConfirmDialog
        open={confirmClear}
        title="Vider toute la base ?"
        message="Tous les épisodes enregistrés seront supprimés définitivement. Pense à exporter une sauvegarde avant."
        confirmLabel="Tout supprimer"
        requireText="VIDER"
        onConfirm={() => void clearAll()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
