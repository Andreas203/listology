import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Household } from '../lib/types'
import { Sheet } from './Sheet'

interface Props {
  open: boolean
  household: Household
  email: string | null
  pendingCount: number
  onSignOut: () => void
  onClose: () => void
}

export function SettingsSheet({ open, household, email, pendingCount, onSignOut, onClose }: Props) {
  const [copied, setCopied] = useState(false)
  const [members, setMembers] = useState<number | null>(null)
  const canShare = typeof navigator.share === 'function'

  useEffect(() => {
    if (!open) return
    setCopied(false)
    let cancelled = false
    supabase
      .from('household_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('household_id', household.id)
      .then(({ count, error }) => {
        if (!cancelled && !error && count != null) setMembers(count)
      })
    return () => {
      cancelled = true
    }
  }, [open, household.id])

  async function copy() {
    try {
      await navigator.clipboard.writeText(household.invite_code)
      setCopied(true)
    } catch {
      window.prompt('Copy this code:', household.invite_code)
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: 'Listology',
        text: `Join our shopping list on Listology. Open ${window.location.origin}, add it to your home screen, sign up and enter the code ${household.invite_code}`,
      })
    } catch {
      /* user cancelled */
    }
  }

  function signOut() {
    if (
      pendingCount > 0 &&
      !window.confirm(`${pendingCount} change(s) haven't synced yet and will be lost. Sign out anyway?`)
    ) {
      return
    }
    onSignOut()
  }

  return (
    <Sheet open={open} title={household.name} onClose={onClose}>
      <section className="stack">
        <div>
          <p className="label">Invite code</p>
          <p className="invite-code" aria-label={`Invite code ${household.invite_code.split('').join(' ')}`}>
            {household.invite_code}
          </p>
          <p className="muted small">
            Your partner signs up in Listology, chooses "Join with code" and enters this.
            {members != null && ` ${members === 1 ? 'Only you are on this list so far.' : `${members} people share this list.`}`}
          </p>
        </div>
        <div className="row">
          <button className="btn btn-secondary" type="button" onClick={copy}>
            {copied ? 'Copied' : 'Copy code'}
          </button>
          {canShare && (
            <button className="btn btn-secondary" type="button" onClick={share}>
              Share
            </button>
          )}
        </div>
        <hr />
        {email && <p className="muted small">Signed in as {email}</p>}
        <button className="btn btn-danger-outline btn-block" type="button" onClick={signOut}>
          Sign out
        </button>
        <button className="btn btn-link btn-block" type="button" onClick={onClose}>
          Close
        </button>
      </section>
    </Sheet>
  )
}
