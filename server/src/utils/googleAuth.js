import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(forceRefresh = false) {
  if (!forceRefresh && Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) {
    const err = new Error('Unable to fetch Firebase public certificates');
    err.status = 502;
    throw err;
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = await response.json();
  certsExpiresAt = Date.now() + Math.max(60, maxAgeSeconds) * 1000;
  return cachedCerts;
}

/**
 * Verifies a Firebase Auth ID token using Google's RS256 X.509 certificates.
 */
export async function verifyFirebaseIdToken(idToken, expectedProjectId) {
  if (!expectedProjectId) {
    const err = new Error('FIREBASE_PROJECT_ID is not configured on the server');
    err.status = 500;
    throw err;
  }

  const decodedComplete = jwt.decode(idToken, { complete: true });
  if (!decodedComplete || typeof decodedComplete === 'string') {
    const err = new Error('Malformed Firebase ID token');
    err.status = 401;
    throw err;
  }

  const { header } = decodedComplete;
  if (header.alg !== 'RS256' || !header.kid) {
    const err = new Error('Invalid Firebase token signature header');
    err.status = 401;
    throw err;
  }

  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    const err = new Error('Unknown Firebase signing key');
    err.status = 401;
    throw err;
  }

  let payload;
  try {
    const publicKey = crypto.createPublicKey(certPem);
    payload = jwt.verify(idToken, publicKey, {
      algorithms: ['RS256'],
      audience: expectedProjectId,
      issuer: `https://securetoken.google.com/${expectedProjectId}`,
    });
  } catch (verifyErr) {
    const err = new Error(
      verifyErr instanceof Error ? `Invalid Firebase token: ${verifyErr.message}` : 'Invalid Firebase token'
    );
    err.status = 401;
    throw err;
  }

  const uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '';
  if (!uid || !email) {
    const err = new Error('Firebase token is missing user identity or email');
    err.status = 401;
    throw err;
  }

  return {
    uid,
    email,
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : email.split('@')[0],
    picture: typeof payload.picture === 'string' ? payload.picture : '',
  };
}
