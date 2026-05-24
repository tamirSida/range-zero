"use client";

import { create } from "zustand";

import type { HitCandidate, Session } from "./cv/types";

/**
 * Ephemeral state that survives in-tab navigation between capture →
 * align → verify steps of a single round. Persisted state lives in
 * Firestore via lib/sessions.ts.
 */
type RoundDraft = {
  sessionId: string;
  roundNumber: number;
  candidates: HitCandidate[];
};

type AppState = {
  activeSession: Session | null;
  roundDraft: RoundDraft | null;
  setActiveSession: (session: Session | null) => void;
  setRoundDraft: (draft: RoundDraft | null) => void;
  updateCandidates: (candidates: HitCandidate[]) => void;
};

export const useAppStore = create<AppState>((set) => ({
  activeSession: null,
  roundDraft: null,
  setActiveSession: (session) => set({ activeSession: session }),
  setRoundDraft: (draft) => set({ roundDraft: draft }),
  updateCandidates: (candidates) =>
    set((state) =>
      state.roundDraft
        ? { roundDraft: { ...state.roundDraft, candidates } }
        : state,
    ),
}));
