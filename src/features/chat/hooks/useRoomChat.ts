import { useCallback, useRef, useState } from 'react';
import { MAX_CHAT_HISTORY, mergeChatEntries } from '../../../free4talk/session';
import type { AppMessage, ChatEntry } from '../../../chess/validation';

interface ChatUser {
  id: string;
}

interface UseRoomChatOptions {
  me: ChatUser | null;
  ready: boolean;
  broadcast: (message: AppMessage) => void;
}

export function useRoomChat({ me, ready, broadcast }: UseRoomChatOptions) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState('');
  const entriesRef = useRef<ChatEntry[]>([]);

  const mergeIncoming = useCallback((entry: ChatEntry) => {
    entriesRef.current = mergeChatEntries(entriesRef.current, [entry]);
    setEntries(entriesRef.current);
  }, []);

  const mergeHistory = useCallback((history: ChatEntry[]) => {
    entriesRef.current = mergeChatEntries(entriesRef.current, history);
    setEntries(entriesRef.current);
  }, []);

  const send = useCallback(() => {
    const message = draft.trim().slice(0, 300);
    if (!message || !me || !ready) return;
    const entry: ChatEntry = {
      id: crypto.randomUUID(),
      from: me.id,
      text: message,
      at: Date.now(),
    };
    mergeIncoming(entry);
    broadcast({
      app: 'F4T_CHESS',
      type: 'CHAT',
      text: entry.text,
      messageId: entry.id,
      at: entry.at,
    });
    setDraft('');
  }, [draft, me, ready, mergeIncoming, broadcast]);

  return {
    entries,
    draft,
    setDraft,
    send,
    entriesRef,
    mergeIncoming,
    mergeHistory,
    maxHistory: MAX_CHAT_HISTORY,
  };
}
