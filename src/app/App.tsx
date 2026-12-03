// The i18n instance is initialised as a side effect of this import, so every
// consumer of <App /> gets translations without an extra setup step.
import '@/core/i18n';
import { AppPreferencesProvider } from '@/app/providers/AppPreferencesProvider';
import { DatabaseGate } from '@/app/providers/DatabaseGate';
import { LocalUserProvider } from '@/app/providers/LocalUserProvider';
import { AppRouter } from '@/app/AppRouter';

/** Application root: preferences → database → active profile → routes. */
export function App() {
  return (
    <AppPreferencesProvider>
      <DatabaseGate>
        <LocalUserProvider>
          <AppRouter />
        </LocalUserProvider>
      </DatabaseGate>
    </AppPreferencesProvider>
  );
}
