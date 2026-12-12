import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useSettings, useTheme } from '../ui/hooks';
import { Icon, type IconName } from '../ui/icons';
import { ToastProvider } from '../ui/Toasts';
import { ExplorerPage } from './pages/Explorer';
import { LogsPage } from './pages/Logs';
import { SettingsPage } from './pages/Settings';
import { StatsPage } from './pages/Stats';

type Route = 'library' | 'stats' | 'logs' | 'settings';

const NAV: readonly { readonly route: Route; readonly label: string; readonly icon: IconName }[] = [
  { route: 'library', label: 'Bibliothèque', icon: 'library' },
  { route: 'stats', label: 'Stats', icon: 'chart' },
  { route: 'logs', label: 'Journal', icon: 'terminal' },
  { route: 'settings', label: 'Réglages', icon: 'settings' },
];

function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '');
  return NAV.find((item) => item.route === name)?.route ?? 'library';
}

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = (): void => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function App(): JSX.Element {
  const route = useHashRoute();
  const { settings, update } = useSettings();
  useTheme(settings.theme);

  return (
    <ToastProvider>
      <div class="flex min-h-screen">
        <nav class="sticky top-0 flex h-screen w-24 shrink-0 flex-col items-center gap-2 border-r-2 border-edge bg-surface py-4" aria-label="Navigation principale">
          <span class="stamp mb-4 flex h-11 w-11 items-center justify-center border-2 border-edge bg-accent text-xl text-accent-ink" aria-hidden="true" title="AnimeTracker">
            観
          </span>
          {NAV.map((item) => (
            <a
              key={item.route}
              href={`#/${item.route}`}
              class={`flex w-[76px] flex-col items-center gap-1 border-2 px-1 py-2 text-[11px] font-bold ${
                route === item.route ? 'border-edge bg-raised shadow-[3px_3px_0_var(--hard)]' : 'muted border-transparent hover:text-text'
              }`}
              aria-current={route === item.route ? 'page' : undefined}
            >
              <Icon name={item.icon} size={20} />
              {item.label}
            </a>
          ))}
        </nav>

        <main class="min-w-0 flex-1">
          {route === 'library' ? <ExplorerPage settings={settings} /> : null}
          {route === 'stats' ? <StatsPage /> : null}
          {route === 'logs' ? <LogsPage /> : null}
          {route === 'settings' ? <SettingsPage settings={settings} update={update} /> : null}
        </main>
      </div>
    </ToastProvider>
  );
}
