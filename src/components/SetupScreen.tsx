import { useState, type FormEvent } from 'react'
import { CenterScreen } from './Screens'

interface Props {
  onCreate: (name: string) => Promise<void>
  onJoin: (code: string) => Promise<void>
  onSignOut: () => void
}

const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)

export function SetupScreen({ onCreate, onJoin, onSignOut }: Props) {
  const [name, setName] = useState('Our list')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(kind: 'create' | 'join', fn: () => Promise<void>) {
    setBusy(kind)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(null)
    }
  }

  function create(e: FormEvent) {
    e.preventDefault()
    void run('create', () => onCreate(name.trim() || 'Our list'))
  }

  function join(e: FormEvent) {
    e.preventDefault()
    void run('join', () => onJoin(code))
  }

  return (
    <CenterScreen>
      <h2>Set up your list</h2>
      <p className="muted">Start a new shared list, or join the one your partner already made.</p>

      <form className="stack" onSubmit={create}>
        <label className="field">
          <span>List name</span>
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn btn-primary btn-block" type="submit" disabled={busy != null}>
          {busy === 'create' ? 'Creating…' : 'Create our list'}
        </button>
      </form>

      <div className="divider">
        <span>or</span>
      </div>

      <form className="stack" onSubmit={join}>
        <label className="field">
          <span>Invite code from your partner</span>
          <input
            className="code-input"
            value={code}
            placeholder="ABC123"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            onChange={(e) => setCode(normalizeCode(e.target.value))}
          />
        </label>
        <button className="btn btn-secondary btn-block" type="submit" disabled={busy != null || code.length !== 6}>
          {busy === 'join' ? 'Joining…' : 'Join with code'}
        </button>
      </form>

      {error && (
        <p className="msg msg-error" role="alert">
          {error}
        </p>
      )}

      <button className="btn btn-link btn-block" type="button" onClick={onSignOut}>
        Sign out
      </button>
    </CenterScreen>
  )
}
