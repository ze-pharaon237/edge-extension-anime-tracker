import { cleanLabel } from '../../shared/text';
import { findSiteByUrl } from '../../shared/sites';
import type { PageExtractor } from './types';

const EPISODE_PAGE = /^https?:\/\/(?:[^/]+\.)?voir-anime\.to\/anime\/[^/]+\/[^/]+\/$/i;

const ANIME_LINK =
  '#manga-reading-nav-head > div > div.entry-header_wrap > div > div.c-breadcrumb > ol > li:nth-child(2) > a';
const EPISODE_SELECT =
  '#manga-reading-nav-head > div > div.select-view > div.c-selectpicker.selectpicker_chapter.chapters_selectbox_holder > label > select';

export const voiranimeExtractor: PageExtractor = {
  kind: 'page',
  id: 'voiranime',

  detect: (url) => EPISODE_PAGE.test(url.href),

  extractMetadata(doc) {
    const anime = cleanLabel(doc.querySelector(ANIME_LINK)?.textContent ?? '');
    const select = doc.querySelector<HTMLSelectElement>(EPISODE_SELECT);
    const episode = cleanLabel(select?.selectedOptions[0]?.textContent ?? '');
    // Sélecteurs absents (page pas encore rendue, ou site modifié) : on réessaiera à la prochaine mutation.
    if (anime === '' || episode === '') return null;

    // TODO pour l'instant le site voir-anime n'autorise pas l'acces aux images et retourne un 403.
    // Pour éviter un ban potentiel, on va éviter de récuperer le cover.
    // const cover = httpUrlOrNull(doc.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content);
    const cover = null;
    const rawTitle = cleanLabel(doc.querySelector('title')?.textContent ?? '');

    return {
      anime,
      episode,
      cover,
      context: {
        ...(rawTitle !== '' ? { rawTitle } : {}),
        pageTitle: doc.title,
        hostname: doc.location.hostname,
      },
    };
  },

  /** Premier iframe dont l'URL appartient à un lecteur connu (les iframes de pub sont ignorés). */
  findPlayerFrame(doc) {
    const frames = doc.querySelectorAll<HTMLIFrameElement>('iframe');
    for (const frame of frames) {
      if (frame.src !== '' && findSiteByUrl(frame.src, 'player') !== null) return frame;
    }
    return null;
  },
};
