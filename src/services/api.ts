import axios from 'axios'

const PUBLIC_ROUTES = ['/auth/login']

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

// Envia o token Bearer automaticamente em todas as rotas exceto públicas
api.interceptors.request.use(
  (config) => {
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
  (error) => Promise.reject(error),
)

// Trata token expirado/inválido (401)
api.interceptors.response.use(
  (response) => response,
  (error) => {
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