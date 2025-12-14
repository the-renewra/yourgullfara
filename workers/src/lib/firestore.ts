/**
 * Firestore REST API adapter for Cloudflare Workers.
 * Replaces firebase-admin with direct REST API calls using service account OAuth2 tokens.
 */

interface ServiceAccountKey {
  project_id: string
  private_key: string
  client_email: string
  token_uri: string
}

interface AccessToken {
  access_token: string
  expires_at: number
}

let cachedToken: AccessToken | null = null

async function getAccessToken(serviceAccountKey: ServiceAccountKey): Promise<string> {
  // Return cached token if still valid (with 5min buffer)
  if (cachedToken && cachedToken.expires_at > Date.now() + 300000) {
    return cachedToken.access_token
  }

  const now = Math.floor(Date.now() / 1000)
  const jwtHeader = { alg: 'RS256', typ: 'JWT' }
  const jwtClaim = {
    iss: serviceAccountKey.client_email,
    sub: serviceAccountKey.client_email,
    aud: serviceAccountKey.token_uri,
    iat: now,
    exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore',
  }

  const headerB64 = btoa(JSON.stringify(jwtHeader))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  const claimB64 = btoa(JSON.stringify(jwtClaim))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  const signatureInput = `${headerB64}.${claimB64}`

  // Import private key for signing
  const pemKey = serviceAccountKey.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '')
  const keyData = Uint8Array.from(atob(pemKey), (c) => c.charCodeAt(0))

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  )

  const signatureBytes = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signatureInput)
  )

  const signatureB64 = btoa(String.fromCharCode(...new Uint8Array(signatureBytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

  const jwt = `${signatureInput}.${signatureB64}`

  // Exchange JWT for access token
  const tokenResponse = await fetch(serviceAccountKey.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  })

  if (!tokenResponse.ok) {
    throw new Error(`Failed to get access token: ${tokenResponse.statusText}`)
  }

  const tokenData = await tokenResponse.json<{ access_token: string; expires_in: number }>()
  cachedToken = {
    access_token: tokenData.access_token,
    expires_at: Date.now() + tokenData.expires_in * 1000,
  }

  return cachedToken.access_token
}

export class FirestoreREST {
  private projectId: string
  private serviceAccountKey: ServiceAccountKey
  private baseUrl: string

  constructor(projectId: string, serviceAccountKeyJson: string) {
    this.projectId = projectId
    this.serviceAccountKey = JSON.parse(serviceAccountKeyJson)
    this.baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  }

  private async request(path: string, options: RequestInit = {}): Promise<any> {
    const token = await getAccessToken(this.serviceAccountKey)
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Firestore REST API error: ${response.status} - ${errorText}`)
    }

    return response.json()
  }

  async getDocument(collectionPath: string, documentId: string): Promise<any> {
    const data = await this.request(`/${collectionPath}/${documentId}`)
    return this.parseDocument(data)
  }

  async setDocument(collectionPath: string, documentId: string, data: Record<string, any>): Promise<void> {
    const firestoreDoc = this.toFirestoreDocument(data)
    await this.request(`/${collectionPath}/${documentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ fields: firestoreDoc }),
    })
  }

  async createDocument(collectionPath: string, data: Record<string, any>, documentId?: string): Promise<string> {
    const firestoreDoc = this.toFirestoreDocument(data)
    const path = documentId ? `/${collectionPath}?documentId=${documentId}` : `/${collectionPath}`
    const response = await this.request(path, {
      method: 'POST',
      body: JSON.stringify({ fields: firestoreDoc }),
    })
    return response.name.split('/').pop()
  }

  async deleteDocument(collectionPath: string, documentId: string): Promise<void> {
    await this.request(`/${collectionPath}/${documentId}`, { method: 'DELETE' })
  }

  private toFirestoreDocument(obj: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {}
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        result[key] = { stringValue: value }
      } else if (typeof value === 'number') {
        result[key] = Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
      } else if (typeof value === 'boolean') {
        result[key] = { booleanValue: value }
      } else if (value instanceof Date) {
        result[key] = { timestampValue: value.toISOString() }
      } else if (value === null) {
        result[key] = { nullValue: null }
      } else if (typeof value === 'object') {
        result[key] = { mapValue: { fields: this.toFirestoreDocument(value) } }
      }
    }
    return result
  }

  private parseDocument(doc: any): any {
    if (!doc.fields) return null
    const result: Record<string, any> = {}
    for (const [key, field] of Object.entries(doc.fields)) {
      const fieldObj = field as any
      if ('stringValue' in fieldObj) result[key] = fieldObj.stringValue
      else if ('integerValue' in fieldObj) result[key] = parseInt(fieldObj.integerValue)
      else if ('doubleValue' in fieldObj) result[key] = fieldObj.doubleValue
      else if ('booleanValue' in fieldObj) result[key] = fieldObj.booleanValue
      else if ('timestampValue' in fieldObj) result[key] = new Date(fieldObj.timestampValue)
      else if ('mapValue' in fieldObj) result[key] = this.parseDocument({ fields: fieldObj.mapValue.fields })
      else if ('nullValue' in fieldObj) result[key] = null
    }
    return result
  }
}
