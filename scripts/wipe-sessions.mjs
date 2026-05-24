#!/usr/bin/env node
/**
 * Deletes every document in the `sessions` collection.
 *
 * Reads the same NEXT_PUBLIC_FIREBASE_* env vars the app uses, so as long
 * as your firestore.rules permit deletes (the MVP rule "allow read, write"
 * does), this works without service-account creds.
 *
 *   node scripts/wipe-sessions.mjs           # dry run, prints what would be deleted
 *   node scripts/wipe-sessions.mjs --confirm # actually deletes
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Load .env.local manually (Node doesn't read it on its own from a plain script).
const envPath = resolve(process.cwd(), ".env.local");
try {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {
  console.error("could not read .env.local — run this from zeroing-mvp/ root");
  process.exit(1);
}

const { initializeApp } = await import("firebase/app");
const { getFirestore, collection, getDocs, deleteDoc, doc } = await import(
  "firebase/firestore"
);

const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});

const db = getFirestore(app);
const snap = await getDocs(collection(db, "sessions"));
const confirm = process.argv.includes("--confirm");

console.log(`Found ${snap.size} session(s).`);
if (snap.size === 0) {
  process.exit(0);
}

for (const d of snap.docs) {
  const data = d.data();
  console.log(
    `  ${confirm ? "DELETE" : "would delete"}: ${d.id}  (rounds=${data.rounds?.length ?? 0}, createdAt=${data.createdAt ?? "?"})`,
  );
  if (confirm) {
    await deleteDoc(doc(db, "sessions", d.id));
  }
}

if (!confirm) {
  console.log("\nDry run only. Re-run with --confirm to actually delete.");
} else {
  console.log(`\nDeleted ${snap.size} session(s).`);
}
process.exit(0);
