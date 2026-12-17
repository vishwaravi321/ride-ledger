import { initializeApp } from 'firebase/app'
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signInWithCredential, signOut, connectAuthEmulator,
} from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from 'firebase/firestore'

// Web config is public by design: access is controlled by firestore.rules, not by these keys.
const config = {
  apiKey: 'AIzaSyBFD6xaAUQMJ6U6RiiQ04MIWZusf4-i_gY',
  authDomain: 'ride-ledger-vr.firebaseapp.com',
  projectId: 'ride-ledger-vr',
  appId: '1:939112865270:web:e130859a8c844523c8fbd7',
  messagingSenderId: '939112865270',
}

export const app = initializeApp(config)
export const auth = getAuth(app)

// Firestore's own IndexedDB cache makes the app offline-first: reads come from the phone,
// writes are queued while offline and sent when the network is back.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

// Local testing against the Firebase emulators: `npm run dev:emu`. Never used in a build.
export const usingEmulators = import.meta.env.DEV && import.meta.env.VITE_EMULATORS === '1'
if (usingEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8085)
  // The auth emulator accepts a made-up Google identity, so tests can sign in without a popup.
  window.__testSignIn = (sub = 'test-rider') =>
    signInWithCredential(
      auth,
      GoogleAuthProvider.credential(JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true, name: 'Test Rider' })),
    )
}

export async function signIn() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    await signInWithPopup(auth, provider)
  } catch (err) {
    // Some browsers block popups, especially an installed PWA: fall back to a redirect.
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(err.code)) {
      await signInWithRedirect(auth, provider)
    } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      throw err
    }
  }
}

export const logOut = () => signOut(auth)
