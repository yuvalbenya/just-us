// Usage: npm run vapid  → prints a VAPID key pair for Web Push
import * as webpush from 'web-push'
const k = webpush.generateVAPIDKeys()
console.log('\nVAPID_PUBLIC_KEY=' + k.publicKey)
console.log('VITE_VAPID_PUBLIC_KEY=' + k.publicKey)
console.log('VAPID_PRIVATE_KEY=' + k.privateKey + '\n')
console.log('Put the private key ONLY in Netlify environment variables (never in Git).')
