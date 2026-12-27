// Local-only test entry. Neither this plugin nor the demo configuration is imported by the app.
import { createServer } from 'vite';
export async function serveLeague() {
  const server = await createServer({
    base: '/',
    server: { host: 'localhost', port: 4175, strictPort: true, hmr: false },
    plugins: [
      {
        name: 'isolated-league',
        enforce: 'pre',
        transformIndexHtml(html) {
          return html.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:8080");
        },
        transform(code, id) {
          // Substitute the network-only Google account chooser with a local test identity.
          if (id.endsWith('/src/context/AuthContext.tsx')) {
            return (
              code.replace('signInWithPopup(auth, googleProvider)', 'testSignIn(auth)') +
              `
            import { signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
            async function testSignIn(auth) {
              if (auth.app.options.projectId !== 'demo-spotsy' || !auth.emulatorConfig) throw Error('Not isolated');
              const identity = JSON.parse(sessionStorage.getItem('league-test'));
              return signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({
                sub: identity.sub, email: identity.email, email_verified: true, name: identity.name
              })));
            }
          `
            );
          }
          if (!id.endsWith('/src/lib/firebase.ts')) return;
          const local = code.replace(
            /import firebaseConfig from [^;]+;/,
            `const firebaseConfig = {projectId:'demo-spotsy',apiKey:'demo-key',authDomain:'demo-spotsy.firebaseapp.com',firestoreDatabaseId:'(default)'};`,
          );
          if (local === code) throw Error('Could not isolate Firebase configuration');
          return (
            local +
            `
          import {connectAuthEmulator} from 'firebase/auth';
          import {connectFirestoreEmulator} from 'firebase/firestore';
          connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings:true});
          connectFirestoreEmulator(db, '127.0.0.1', 8080);
        `
          );
        },
      },
    ],
  });
  await server.listen();
  return server;
}
