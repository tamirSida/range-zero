import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { v4 as uuid } from "uuid";

import { getDb } from "./firebase";
import type { Hit, Round, Session } from "./cv/types";

const SESSIONS = "sessions";

export async function createSession(
  expectedShotsPerRound: number,
): Promise<Session> {
  const session: Session = {
    sessionId: uuid(),
    createdAt: new Date().toISOString(),
    targetType: "fixed_grid_target",
    expectedShotsPerRound,
    rounds: [],
  };
  await setDoc(doc(getDb(), SESSIONS, session.sessionId), session);
  return session;
}

export async function getSession(sessionId: string): Promise<Session | null> {
  const snap = await getDoc(doc(getDb(), SESSIONS, sessionId));
  return snap.exists() ? (snap.data() as Session) : null;
}

export async function listSessions(): Promise<Session[]> {
  const q = query(collection(getDb(), SESSIONS), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Session);
}

export async function appendRound(
  sessionId: string,
  round: Round,
): Promise<void> {
  const ref = doc(getDb(), SESSIONS, sessionId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error(`Session ${sessionId} not found`);
  const session = snap.data() as Session;
  await updateDoc(ref, {
    rounds: [...session.rounds, round],
  });
}

export async function saveBaseline(
  sessionId: string,
  baselineImageB64: string,
): Promise<void> {
  const ref = doc(getDb(), SESSIONS, sessionId);
  await updateDoc(ref, { baselineImageB64 });
}

export function previousHits(session: Session): Hit[] {
  return session.rounds.flatMap((r) => r.confirmedHits);
}
