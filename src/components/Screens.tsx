import type { ReactNode } from 'react'

/** Centered card layout used by the auth / setup / status screens. */
export function CenterScreen({ children }: { children: ReactNode }) {
  return (
    <main className="center-screen">
      <div className="brand">
        <img src="/logo.svg" alt="" width="56" height="56" />
        <h1>Listology</h1>
      </div>
      <div className="card">{children}</div>
    </main>
  )
}

export function Splash() {
  return (
    <main className="center-screen" aria-busy="true">
      <div className="brand">
        <img src="/logo.svg" alt="" width="56" height="56" />
        <h1>Listology</h1>
      </div>
      <div className="spinner" aria-label="Loading" />
    </main>
  )
}

export function NotConfigured() {
  return (
    <CenterScreen>
      <h2>Not configured yet</h2>
      <p>
        This copy of Listology doesn't know which Supabase project to talk to. Set{' '}
        <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (in <code>.env.local</code> for
        local development, or in the Vercel project's environment variables), then rebuild and redeploy.
      </p>
    </CenterScreen>
  )
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <CenterScreen>
      <h2>Can't load your list</h2>
      <p>{message}</p>
      <button className="btn btn-primary btn-block" onClick={onRetry}>
        Try again
      </button>
    </CenterScreen>
  )
}
