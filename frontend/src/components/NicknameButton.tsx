import { useState } from 'react';
import { setNickname, useNicknames } from '../lib/nicknames';
import { localStore } from '../lib/recent';

export default function NicknameButton({ address }: { address: string }) {
  const current = useNicknames()[address] ?? '';
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <button type="button" className="neu-raised neu-press button nickname" onClick={() => setDraft(current)}>
        {current ? 'Edit nickname' : 'Add nickname'}
      </button>
    );
  }
  return (
    <form
      className="nickname-form"
      onSubmit={(e) => {
        e.preventDefault();
        setNickname(localStore(), address, draft);
        setDraft(null);
      }}
    >
      <label className="sr-only" htmlFor="nickname">
        Nickname, saved on this device. Leave empty to remove.
      </label>
      <input id="nickname" autoFocus maxLength={30} value={draft} placeholder="e.g. Cold wallet" onChange={(e) => setDraft(e.target.value)} />
      <button type="submit" className="neu-raised neu-press button">
        Save
      </button>
      <button type="button" className="clear muted small" onClick={() => setDraft(null)}>
        Cancel
      </button>
    </form>
  );
}
