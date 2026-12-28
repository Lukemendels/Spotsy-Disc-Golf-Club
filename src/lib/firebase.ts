import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const MAINTAINER_EMAIL = 'lukemendelsohn@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export function isSiteMaintainer(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.providerData.some(provider => provider.providerId === 'google.com') &&
      user.email?.toLowerCase() === MAINTAINER_EMAIL,
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(error: unknown, operation: OperationType, path: string | null): never {
  const code = (error as { code?: string })?.code;
  // Diagnostics belong in the developer console, never in player alerts.
  console.error('Firestore operation failed', { operation, collection: path?.split('/')[0], code });
  const reading = operation === OperationType.GET || operation === OperationType.LIST;
  throw new Error(reading
    ? 'We couldn’t load the latest details. Refresh the page or ask the organizer for help.'
    : 'We couldn’t save that change. Refresh and check your details before trying again.');
}

// Local validation errors describe the next action. SDK errors can include document paths.
export function actionMessage(error: unknown): string {
  return error instanceof Error && !('code' in error) && error.name === 'Error' && !/firestore|firebase/i.test(error.message)
    ? error.message
    : 'Couldn’t finish that change. Refresh the page and check your details before trying again.';
}
