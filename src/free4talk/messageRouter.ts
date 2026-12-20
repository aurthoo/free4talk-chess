import { isAppMessage } from '../chess/validation';
import type { DisplayMode, Participant, Free4TalkBridge } from './protocol';
import type { MutableRefObject } from 'react';
import type { ChatEntry, GameSnapshot } from '../chess/validation';
import type { Chess } from 'chess.js';
import type { SessionHandlersRef } from './sessionHandlers';
import { handleHostMessage } from './handlers/hostMessages';
import { handleSyncMessage } from './handlers/syncMessages';
import { handleMoveMessage } from './handlers/moveMessages';
import { handleGameActionMessage } from './handlers/gameActionMessages';
import { handleChatMessage } from './handlers/chatMessages';
import type { Identity, RouterContext } from './handlers/types';
import { handleNoticeMessage } from './handlers/noticeMessages';

export type { Identity } from './handlers/types';

export interface UseFree4TalkSessionOptions {
  bridgeRef: MutableRefObject<Free4TalkBridge | null>;
  meRef: MutableRefObject<Identity | null>;
  participantsRef: MutableRefObject<Participant[]>;
  snapshotRef: MutableRefObject<GameSnapshot | null>;
  gameRef: MutableRefObject<Chess>;
  chatRef: MutableRefObject<ChatEntry[]>;
  processedRequests: MutableRefObject<Set<string>>;
  processedActions: MutableRefObject<Set<string>>;
  drawOfferRef: MutableRefObject<boolean>;
  drawOfferFromRef: MutableRefObject<string | null>;
  handlersRef: SessionHandlersRef;
  startGameRef: MutableRefObject<(opponentId?: string) => void>;
  mergeIncomingChat: (entry: ChatEntry) => void;
  mergeChatHistory: (entries: ChatEntry[]) => void;
  setMe: (identity: Identity) => void;
  setParticipants: (participants: Participant[]) => void;
  setDisplayMode: (mode: DisplayMode) => void;
  setReady: (ready: boolean) => void;
  setNotice: (notice: string) => void;
  setDrawOffer: (offered: boolean) => void;
  setDrawOfferFrom: (id: string | null) => void;
}

type BridgeMessage = { cmd: string; data?: unknown; from?: unknown };
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isBridgeMessage = (value: unknown): value is BridgeMessage =>
  isRecord(value) && typeof value.cmd === 'string';

/** Thin, ordered dispatcher. Each protocol family owns its own authorization boundary. */
export function createFree4TalkMessageHandler(options: UseFree4TalkSessionOptions, bridge: Free4TalkBridge) {
  const context: RouterContext = { ...options, bridge };
  return (rawMessage: unknown) => {
    if (!isBridgeMessage(rawMessage)) return;
    const message = rawMessage;
    if (handleHostMessage(context, message)) return;
    if (message.cmd !== 'MESSAGE' || !isAppMessage(message.data)) return;
    const data = message.data;
    const sender = typeof message.from === 'string' ? message.from : '';
    // Free4Talk's outer sender is authoritative; payload identities are never used as sender.
    if (!sender || sender === context.meRef.current?.id) return;
    const incoming = { sender, data };
    if (handleSyncMessage(context, incoming)) return;
    if (handleMoveMessage(context, incoming)) return;
    if (handleGameActionMessage(context, incoming)) return;
    if (handleNoticeMessage(context, incoming)) return;
    handleChatMessage(context, incoming);
  };
}
