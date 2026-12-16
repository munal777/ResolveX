import { ApiClientError, type ApiResponse } from '../types/api'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

const ACCESS_TOKEN_KEY = 'resolvex_access_token'
const REFRESH_TOKEN_KEY = 'resolvex_refresh_token'

export const tokenStorage = {
  getAccess: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: (access: string, refresh?: string) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, access)
    if (refresh) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refresh)
    }
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
  },
}

let onUnauthorizedCallback: (() => void) | null = null
let refreshInFlight: Promise<string | null> | null = null

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler
}

async function tryRefreshAccessToken(): Promise<string | null> {
  const refresh = tokenStorage.getRefresh()
  if (!refresh) return null

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh }),
        })
        if (!res.ok) return null
        const json = (await res.json()) as ApiResponse<{ access: string; refresh?: string }>
        if (!json.IsSuccess || !json.Result?.access) return null
        tokenStorage.setTokens(json.Result.access, json.Result.refresh)
        return json.Result.access
      } catch {
        return null
      } finally {
        refreshInFlight = null
      }
    })()
  }

  return refreshInFlight
}

export function buildQueryString(params: object): string {
  const search = new URLSearchParams()
  Object.entries(params as Record<string, unknown>).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  })
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  skipAuth?: boolean
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, skipAuth = false } = options
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`

  const execute = async (accessToken: string | null) => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }
    if (!skipAuth && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`
    }

    return fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  }

  let response = await execute(tokenStorage.getAccess())

  // Attempt one transparent JWT access token refresh on 401
  if (response.status === 401 && !skipAuth && tokenStorage.getRefresh()) {
    const newAccess = await tryRefreshAccessToken()
    if (newAccess) {
      response = await execute(newAccess)
    } else {
      tokenStorage.clear()
      onUnauthorizedCallback?.()
    }
  }

  let parsed: ApiResponse<T>
  try {
    parsed = (await response.json()) as ApiResponse<T>
  } catch {
    throw new ApiClientError(response.status, ['Server returned an invalid response.'])
  }

  if (!response.ok || !parsed.IsSuccess) {
    const errors =
      Array.isArray(parsed.ErrorMessage) && parsed.ErrorMessage.length > 0
        ? parsed.ErrorMessage
        : ['Request failed. Please try again.']
    throw new ApiClientError(parsed.StatusCode || response.status, errors, parsed.Result)
  }

  return parsed.Result
}
