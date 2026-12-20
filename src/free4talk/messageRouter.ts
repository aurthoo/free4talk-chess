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

function handleOwnerNotice(context: RouterContext, sender: string, data: Extract<import('../chess/validation').AppMessage, {type:'NOTICE'}>) {
  const current = context.snapshotRef.current;
  const senderRole = context.participantsRef.current.find(p => p.id === sender)?.role;
  const validOfferer = !!current && (data.offerer === current.whiteId || data.offerer === current.blackId);
  if (senderRole !== 'OWNER' || !current || data.gameId !== current.gameId ||
      data.revision !== (current.revision || 0) || !validOfferer) return;
  context.drawOfferRef.current = true;
  context.drawOfferFromRef.current = data.offerer;
  context.setDrawOffer(true);
  context.setDrawOfferFrom(data.offerer);
  context.setNotice(data.text);
}

function handleReject(context: RouterContext, sender: string, data: Extract<import('../chess/validation').AppMessage, {type:'REJECT'}>) {
  const current = context.snapshotRef.current;
  if (context.participantsRef.current.find(p => p.id === sender)?.role !== 'OWNER' ||
      !current || data.gameId !== current.gameId) return;
  context.setNotice(`Request rejected: ${data.reason.replace(/-/g, ' ')}. Please sync and try again.`);
}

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
    if (data.type === 'REJECT') { handleReject(context, sender, data); return; }
    if (data.type === 'NOTICE') { handleOwnerNotice(context, sender, data); return; }
    handleChatMessage(context, incoming);
  };
}
