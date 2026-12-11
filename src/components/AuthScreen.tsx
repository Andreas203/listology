import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { CenterScreen } from './Screens'

type Mode = 'signin' | 'signup'

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) setError(friendly(error.message))
        // On success onAuthStateChange swaps this screen out.
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
        if (error) setError(friendly(error.message))
        else if (!data.session) {
          setNotice('Almost there! Check your email and tap the confirmation link, then come back here and sign in.')
          setMode('signin')
        }
      }
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <CenterScreen>
      <h2>{mode === 'signin' ? 'Sign in' : 'Create an account'}</h2>
      <p className="muted">A shared shopping list for the two of you.</p>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="msg msg-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="msg msg-info" role="status">
            {notice}
          </p>
        )}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <button
        className="btn btn-link btn-block"
        type="button"
        onClick={() => {
          setMode(mode === 'signin' ? 'signup' : 'signin')
          setError(null)
        }}
      >
        {mode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </CenterScreen>
  )
}

function friendly(message: string): string {
  if (/fetch|network/i.test(message)) return "Couldn't reach the server. Check your connection and try again."
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first (check your inbox), then sign in.'
  return message
}
