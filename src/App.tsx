import { AuthScreen } from './components/AuthScreen'
import { ListScreen } from './components/ListScreen'
import { ErrorScreen, NotConfigured, Splash } from './components/Screens'
import { SetupScreen } from './components/SetupScreen'
import { useHousehold } from './hooks/useHousehold'
import { useSession } from './hooks/useSession'
import { signOut } from './lib/auth'
import { isConfigured } from './lib/supabase'
import type { AuthUser } from './lib/types'

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return <Root />
}

function Root() {
  const { ready, user, live } = useSession()
  if (!ready) return <Splash />
  if (!user) return <AuthScreen />
  return <HouseholdGate key={user.id} user={user} live={live} />
}

function HouseholdGate({ user, live }: { user: AuthUser; live: boolean }) {
  const { household, status, refresh, create, join } = useHousehold(user.id, live)
  const doSignOut = () => void signOut()

  if (household && status === 'ready') {
    return <ListScreen key={household.id} household={household} user={user} live={live} onSignOut={doSignOut} />
  }
  if (status === 'none') return <SetupScreen onCreate={create} onJoin={join} onSignOut={doSignOut} />
  if (status === 'error') {
    return (
      <ErrorScreen
        message="Couldn't reach the server. Check your connection and try again."
        onRetry={() => void refresh()}
      />
    )
  }
  return <Splash />
}
