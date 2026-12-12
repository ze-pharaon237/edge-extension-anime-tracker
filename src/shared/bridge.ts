import {
  isPushEnvelope,
  isResult,
  type MessageType,
  type PushEnvelope,
  type PushProtocol,
  type PushType,
  type RequestOf,
  type ResponseOf,
  type Result,
} from './protocol';
import { errorMessage } from './text';

/** `request('GET_STATS')` sans payload, `request('FIND_EPISODES', input)` avec. */
export type PayloadArgs<K extends MessageType> = undefined extends RequestOf<K>
  ? [payload?: RequestOf<K>]
  : [payload: RequestOf<K>];

/** Variante non variadique, pratique pour les wrappers génériques (hooks). */
export async function requestRaw<K extends MessageType>(
  type: K,
  payload: RequestOf<K>,
): Promise<Result<ResponseOf<K>>> {
  try {
    const response: unknown = await chrome.runtime.sendMessage({ type, payload });
    if (isResult(response)) return response as Result<ResponseOf<K>>;
    return { ok: false, error: 'Réponse invalide du background.' };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** Envoie une requête au background. Ne lève jamais : retourne un `Result`. */
export function request<K extends MessageType>(type: K, ...args: PayloadArgs<K>): Promise<Result<ResponseOf<K>>> {
  const [payload] = args as readonly unknown[];
  return requestRaw(type, payload as RequestOf<K>);
}

export class BackgroundError extends Error {
  constructor(
    readonly requestType: MessageType,
    message: string,
  ) {
    super(message);
    this.name = 'BackgroundError';
  }
}

/** Comme `request`, mais lève une `BackgroundError` en cas d'échec (pour try/catch dans l'UI). */
export async function call<K extends MessageType>(type: K, ...args: PayloadArgs<K>): Promise<ResponseOf<K>> {
  const result = await request(type, ...args);
  if (!result.ok) throw new BackgroundError(type, result.error);
  return result.data;
}

/** Écoute un message poussé par le background. Retourne la fonction de désabonnement. */
export function onPush<K extends PushType>(type: K, listener: (payload: PushProtocol[K]) => void): () => void {
  const handler = (message: unknown): false => {
    if (isPushEnvelope(message) && message.push === type) {
      listener((message as PushEnvelope<K>).payload);
    }
    return false;
  };
  chrome.runtime.onMessage.addListener(handler);
  return () => chrome.runtime.onMessage.removeListener(handler);
}
