import { ApiRequestError, apiErrorMessage, fetchName } from './api';
import { detectId, type IdKind } from './detect';

export const isName = (text: string) => /^[^\s/?#%\\]{1,64}\.(sol|sns)$/iu.test(text.trim());

export const pausedText = (asked: string, name: string) => `${asked.trim()} cannot be looked up yet: .sol names are switched off until their new system starts. If you mean the older name, use ${name}.`;

/** Like detectId, but also looks up .sns names. Never throws: a name that did not work comes back with a problem to show. */
export async function findId(text: string): Promise<{ type: IdKind; id: string; problem?: string }> {
  if (!isName(text)) return detectId(text);
  try {
    const found = await fetchName(text.trim());
    if (found.paused) return { type: 'unknown', id: text, problem: pausedText(text, found.name) };
    return { type: 'address', id: found.address };
  } catch (e) {
    return { type: 'unknown', id: text, problem: e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : 'Something went wrong. Try again.' };
  }
}
