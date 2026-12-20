import { useEffect } from 'react';
import { Free4TalkBridge } from './protocol';
import { createFree4TalkMessageHandler, type UseFree4TalkSessionOptions } from './messageRouter';

/** Owns the Free4Talk iframe bridge lifecycle; routing lives in messageRouter. */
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
    const unsubscribe = bridge.subscribe(createFree4TalkMessageHandler({
      bridgeRef, meRef, participantsRef, snapshotRef, gameRef, chatRef,
      processedRequests, processedActions, drawOfferRef, drawOfferFromRef,
      handlersRef, startGameRef, mergeIncomingChat, mergeChatHistory,
      setMe, setParticipants, setDisplayMode, setReady, setNotice,
      setDrawOffer, setDrawOfferFrom,
    }, bridge));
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
