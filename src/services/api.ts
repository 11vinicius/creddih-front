import axios from 'axios'

const PUBLIC_ROUTES = ['/auth/login']
const MIN_LOADING_MS = 1500

export const AUTH_LOADING_EVENT = 'auth-layout:loading'

function emitLoading(active: boolean) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(AUTH_LOADING_EVENT, { detail: { active } }))
}

let activeRequests = 0
let minTimer: ReturnType<typeof setTimeout> | null = null
let minElapsed = true

function startRequestLoading() {
  activeRequests += 1
  if (activeRequests === 1) {
    minElapsed = false
    if (minTimer) clearTimeout(minTimer)
    emitLoading(true)
    minTimer = setTimeout(() => {
      minElapsed = true
      if (activeRequests === 0) emitLoading(false)
    }, MIN_LOADING_MS)
  }
}

function stopRequestLoading() {
  activeRequests = Math.max(0, activeRequests - 1)
  if (activeRequests === 0 && minElapsed) {
    emitLoading(false)
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return (
    localStorage.getItem('access_token') ||
    sessionStorage.getItem('access_token')
  )
}

export function clearAuth(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem('access_token')
  localStorage.removeItem('user')
  sessionStorage.removeItem('access_token')
  sessionStorage.removeItem('user')
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use(
  (config) => {
    startRequestLoading()

    const url = config.url || ''
    const isPublicRoute = PUBLIC_ROUTES.some((route) => url.includes(route))

    if (!isPublicRoute) {
      const token = getToken()
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    }

    if (config.data instanceof FormData) {
      if (typeof config.headers?.set === 'function') {
        config.headers.set('Content-Type', undefined)
      } else if (config.headers) {
        delete config.headers['Content-Type']
      }
      config.transformRequest = [(data) => data]
    }

    return config
  },
  (error) => {
    stopRequestLoading()
    return Promise.reject(error)
  },
)

api.interceptors.response.use(
  (response) => {
    stopRequestLoading()
    return response
  },
  (error) => {
    stopRequestLoading()

    const status = error.response?.status
    const url = error.config?.url || ''
    const isLoginRequest = url.includes('/auth/login')

    if (status === 401 && !isLoginRequest) {
      clearAuth()
      if (window.location.pathname !== '/signin') {
        window.location.href = '/signin'
      }
    }

    return Promise.reject(error)
  },
)