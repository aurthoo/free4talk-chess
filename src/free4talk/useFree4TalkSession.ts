import { useEffect, type MutableRefObject } from 'react';
import { Chess } from 'chess.js';
import type { AppMessage, ChatEntry, GameSnapshot } from '../chess/validation';
import type { SessionHandlersRef } from './sessionHandlers';
import { isAppMessage } from '../chess/validation';
import { authorizeGameAction, authorizeMoveRequest } from '../chess/authority';
import { acceptDraw, canRequestRematch, offerDraw, resignGame } from '../chess/transitions';
import { decideIncomingSnapshot, MAX_CHAT_HISTORY } from './session';
import { Free4TalkBridge, type DisplayMode, type Participant, type Role } from './protocol';

type Identity = { id: string; role: Role };
type BridgeMessage = { cmd: string; data?: unknown; from?: string };

const isBridgeMessage = (value: unknown): value is BridgeMessage =>
  isRecord(value) && typeof value.cmd === 'string';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isParticipant = (value: unknown): value is Participant =>
  isRecord(value) && typeof value.id === 'string' &&
  (value.role === 'OWNER' || value.role === 'GUEST');

interface UseFree4TalkSessionOptions {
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

/** Owns the Free4Talk iframe bridge lifecycle and all inbound host/app message routing. */
export function useFree4TalkSession(options: UseFree4TalkSessionOptions) {
  const {
    bridgeRef, meRef, participantsRef, snapshotRef, gameRef, chatRef,
    processedRequests, processedActions, drawOfferRef, drawOfferFromRef,
    handlersRef, startGameRef, mergeIncomingChat, mergeChatHistory,
    setMe, setParticipants, setDisplayMode, setReady, setNotice,
    setDrawOffer, setDrawOfferFrom,
  } = options;

  useEffect(() => {
    const bridge = new Free4TalkBridge();
    bridgeRef.current = bridge;

    const unsubscribe = bridge.subscribe((rawMessage: unknown) => {
      if (!isBridgeMessage(rawMessage)) return;
      const message = rawMessage;
      if (message.cmd === 'ME' && isRecord(message.data) && typeof message.data.id === 'string' &&
          (message.data.role === 'OWNER' || message.data.role === 'GUEST')) {
        const identity = { id: message.data.id, role: message.data.role as Role };
        meRef.current = identity;
        setMe(identity);
      } else if (message.cmd === 'PARTICIPANT_LIST' && Array.isArray(message.data)) {
        const list = message.data.filter(isParticipant);
        participantsRef.current = list;
        setParticipants(list);

        if (meRef.current?.role === 'OWNER') {
          const recipients = list.filter(participant => participant.id !== meRef.current?.id).map(participant => participant.id);
          if (recipients.length && snapshotRef.current) {
            bridge.send(recipients, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
          }
          if (recipients.length) {
            bridge.send(recipients, {
              app: 'F4T_CHESS',
              type: 'CHAT_HISTORY',
              entries: chatRef.current.slice(-MAX_CHAT_HISTORY),
            }, 'TCP');
          }
        } else if (meRef.current?.role === 'GUEST') {
          const owner = list.find(participant => participant.role === 'OWNER');
          if (owner) bridge.send(owner.id, { app: 'F4T_CHESS', type: 'SYNC_REQUEST', version: 1 }, 'TCP');
          else setNotice('The session OWNER is unavailable. Waiting for the OWNER to return; no replacement will be elected.');
        }
      } else if (message.cmd === 'DISPLAY_MODE') {
        setDisplayMode(message.data === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL');
      } else if (message.cmd === 'READY') {
        setReady(true);
        setNotice('Connected to Free4Talk. Waiting for a game.');
        bridge.send(
          participantsRef.current.filter(participant => participant.id !== meRef.current?.id).map(participant => participant.id),
          { app: 'F4T_CHESS', type: 'HELLO', version: 1 },
          'TCP',
        );
      } else if (message.cmd === 'MESSAGE' && isAppMessage(message.data)) {
        const data = message.data;
        const sender = String(message.from || '');
        if (!sender || sender === meRef.current?.id) return;

        if (data.type === 'HELLO' || data.type === 'SYNC_REQUEST') {
          if (meRef.current?.role === 'OWNER') {
            if (snapshotRef.current) {
              bridge.send(sender, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
            }
            bridge.send(sender, {
              app: 'F4T_CHESS',
              type: 'CHAT_HISTORY',
              entries: chatRef.current.slice(-MAX_CHAT_HISTORY),
            }, 'TCP');
          }
        } else if (data.type === 'START' || data.type === 'STATE') {
          if (participantsRef.current.find(participant => participant.id === sender)?.role === 'OWNER') {
            const decision = decideIncomingSnapshot({
              senderIsOwner: true,
              current: snapshotRef.current,
              incoming: data.snapshot,
            });
            if (decision.accepted) handlersRef.current.installSnapshot(data.snapshot);
          }
        } else if (data.type === 'MOVE_REQUEST' && meRef.current?.role === 'OWNER') {
          const current = snapshotRef.current;
          if (!current) return;
          const expectedPlayer = gameRef.current.turn() === 'w' ? current.whiteId : current.blackId;
          const decision = authorizeMoveRequest({
            request: data,
            senderId: sender,
            expectedPlayerId: expectedPlayer,
            gameId: current.gameId,
            revision: current.revision || 0,
            gameFinished: !!current.result,
            processedRequestIds: processedRequests.current,
          });
          if (!decision.accepted) {
            bridge.send(sender, {
              app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
              requestId: data.requestId, reason: decision.reason, revision: current.revision || 0,
            }, 'TCP');
            return;
          }

          const historyLength = gameRef.current.history().length;
          try {
            const move = gameRef.current.move({
              from: data.from,
              to: data.to,
              ...(data.promotion ? { promotion: data.promotion } : {}),
            });
            if (move && gameRef.current.history().length === historyLength + 1) {
              handlersRef.current.updateAfterMove(move);
            } else {
              bridge.send(sender, {
                app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
                requestId: data.requestId, reason: 'illegal-move', revision: current.revision || 0,
              }, 'TCP');
            }
          } catch {
            bridge.send(sender, {
              app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
              requestId: data.requestId, reason: 'illegal-move', revision: current.revision || 0,
            }, 'TCP');
          }
        } else if (data.type === 'ACTION' && meRef.current?.role === 'OWNER' && snapshotRef.current) {
          const current = snapshotRef.current;
          const decision = authorizeGameAction({
            request: data,
            senderId: sender,
            whiteId: current.whiteId,
            blackId: current.blackId,
            gameId: current.gameId,
            revision: current.revision || 0,
            gameFinished: !!current.result,
            drawOfferFrom: drawOfferFromRef.current,
            processedRequestIds: processedActions.current,
          });
          if (!decision.accepted) {
            bridge.send(sender, {
              app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
              requestId: data.requestId, reason: decision.reason, revision: current.revision || 0,
            }, 'TCP');
            return;
          }

          if (data.action === 'RESIGN') {
            const next = resignGame(current, sender, Date.now());
            if (next) handlersRef.current.publishState(next);
          } else if (data.action === 'DRAW_OFFER') {
            const offerer = offerDraw(current, sender, drawOfferFromRef.current);
            if (!offerer) return;
            drawOfferRef.current = true;
            drawOfferFromRef.current = offerer;
            setDrawOffer(true);
            setDrawOfferFrom(offerer);
            handlersRef.current.broadcast({
              app: 'F4T_CHESS', type: 'NOTICE', gameId: current.gameId,
              revision: current.revision || 0, text: 'Your opponent offers a draw.', offerer,
            });
          } else if (data.action === 'DRAW_ACCEPT') {
            const next = acceptDraw(current, sender, drawOfferFromRef.current, Date.now());
            if (next) handlersRef.current.publishState(next);
          } else if (data.action === 'REMATCH' && canRequestRematch(current, sender)) {
            startGameRef.current(current.mode === 'room' ? current.blackId as string : undefined);
          }
        } else if (data.type === 'REJECT') {
          const current = snapshotRef.current;
          if (participantsRef.current.find(participant => participant.id === sender)?.role !== 'OWNER' ||
              !current || data.gameId !== current.gameId) return;
          setNotice(`Request rejected: ${data.reason.replace(/-/g, ' ')}. Please sync and try again.`);
        } else if (data.type === 'NOTICE') {
          const current = snapshotRef.current;
          const senderRole = participantsRef.current.find(participant => participant.id === sender)?.role;
          const validOfferer = !!current && (data.offerer === current.whiteId || data.offerer === current.blackId);
          if (senderRole !== 'OWNER' || !current || data.gameId !== current.gameId ||
              data.revision !== (current.revision || 0) || !validOfferer) return;
          drawOfferRef.current = true;
          drawOfferFromRef.current = data.offerer;
          setDrawOffer(true);
          setDrawOfferFrom(data.offerer);
          setNotice(data.text);
        } else if (data.type === 'CHAT') {
          if (!participantsRef.current.some(participant => participant.id === sender)) return;
          mergeIncomingChat({ id: data.messageId, from: sender, text: data.text, at: data.at });
        } else if (data.type === 'CHAT_HISTORY') {
          if (participantsRef.current.find(participant => participant.id === sender)?.role !== 'OWNER') return;
          mergeChatHistory(data.entries);
        }
      }
    });

    bridge.ready();
    return () => {
      unsubscribe();
      bridge.destroy();
      if (bridgeRef.current === bridge) bridgeRef.current = null;
    };
  }, [
    bridgeRef, meRef, participantsRef, snapshotRef, gameRef, chatRef,
    processedRequests, processedActions, drawOfferRef, drawOfferFromRef,
    handlersRef, startGameRef, mergeIncomingChat, mergeChatHistory,
    setMe, setParticipants, setDisplayMode, setReady, setNotice,
    setDrawOffer, setDrawOfferFrom,
  ]);
}
