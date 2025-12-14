/**
 * JWKS token verification using Web Crypto API (Workers-compatible).
 * Replaces @clerk/nextjs/server and jose Node libraries.
 */

interface JWK {
  kty: string
  use?: string
  kid: string
  alg: string
  n?: string
  e?: string
  x?: string
  y?: string
  crv?: string
}

interface JWKSet {
  keys: JWK[]
}

interface DecodedToken {
  header: { kid?: string; alg?: string }
  payload: Record<string, any>
  signature: string
}

function base64UrlDecode(str: string): Uint8Array {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function decodeJWT(token: string): DecodedToken {
  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format')
  }

  const headerBytes = base64UrlDecode(parts[0])
  const payloadBytes = base64UrlDecode(parts[1])
  const header = JSON.parse(new TextDecoder().decode(headerBytes))
  const payload = JSON.parse(new TextDecoder().decode(payloadBytes))

  return { header, payload, signature: parts[2] }
}

async function importJWK(jwk: JWK): Promise<CryptoKey> {
  const algorithm =
    jwk.kty === 'RSA'
      ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
      : jwk.kty === 'EC'
      ? { name: 'ECDSA', namedCurve: jwk.crv ?? 'P-256' }
      : null

  if (!algorithm) {
    throw new Error(`Unsupported key type: ${jwk.kty}`)
  }

  return crypto.subtle.importKey('jwk', jwk as JsonWebKey, algorithm, false, ['verify'])
}

export async function fetchJWKS(jwksUrl: string): Promise<JWKSet> {
  const response = await fetch(jwksUrl)
  if (!response.ok) {
    throw new Error(`Failed to fetch JWKS: ${response.statusText}`)
  }
  return response.json()
}

export async function verifyToken(token: string, jwksUrl: string): Promise<Record<string, any>> {
  const decoded = decodeJWT(token)
  const { kid, alg } = decoded.header

  if (!kid) {
    throw new Error('Token missing kid header')
  }

  const jwks = await fetchJWKS(jwksUrl)
  const jwk = jwks.keys.find((k) => k.kid === kid)

  if (!jwk) {
    throw new Error(`No matching key found for kid: ${kid}`)
  }

  const publicKey = await importJWK(jwk)

  // Reconstruct the signed data (header + payload)
  const tokenParts = token.split('.')
  const signedData = new TextEncoder().encode(`${tokenParts[0]}.${tokenParts[1]}`)
  const signature = base64UrlDecode(decoded.signature)

  const algorithm = jwk.alg === 'RS256' ? { name: 'RSASSA-PKCS1-v1_5' } : { name: 'ECDSA', hash: 'SHA-256' }

  const isValid = await crypto.subtle.verify(algorithm, publicKey, signature, signedData)

  if (!isValid) {
    throw new Error('Invalid token signature')
  }

  return decoded.payload
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  return authHeader.substring(7)
}
