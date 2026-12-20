/**
 * Service worker : point d'entrée unique entre les pages (popup, options, content scripts) et la base.
 *   options / popup / content  →  background (router)  →  db (IndexedDB)
 * Il centralise aussi le journal de tous les contextes (message APP_LOG).
 */
import { createLogger, installGlobalErrorLogging } from '../shared/logger';
import { createSettingsStore } from '../shared/settings';
import { syncFormerUrlRules } from './former-urls';
import { createLogStore } from './log-store';
import { createRouter } from './router';
import { createTabSessionStore } from './sessions';
import { createTracker } from './tracking';

const settings = createSettingsStore();
const logs = createLogStore(settings);
const sessions = createTabSessionStore();

const log = createLogger('background', 'core', (entry) => logs.append(entry));
installGlobalErrorLogging(log);

const tracker = createTracker({ settings, sessions, log: log.child('tracking') });
const route = createRouter({ settings, logs, sessions, tracker, log: log.child('router') });

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const pending = route(message, sender);
  if (pending === null) return false;
  void pending.then(sendResponse);
  return true; // réponse asynchrone
});

chrome.runtime.onInstalled.addListener((details) => {
  log.info('Extension installée ou mise à jour', { reason: details.reason, version: chrome.runtime.getManifest().version });
});

// Correction des anciennes adresses des sites déclarés (formerHosts) : règles alignées sur le réglage.
const formerUrlsLog = log.child('former-urls');
void settings.ready.then((current) => syncFormerUrlRules(current.fixFormerUrls, formerUrlsLog));
settings.subscribe((current) => void syncFormerUrlRules(current.fixFormerUrls, formerUrlsLog));

// Nettoyage de l'état par onglet.
chrome.tabs.onRemoved.addListener((tabId) => {
  void sessions.clear(tabId);
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') void sessions.clear(tabId);
});

void logs.ready.then(() => log.debug('Service worker démarré'));
