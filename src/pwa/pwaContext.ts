import { createContext, useContext } from 'react';
import type { ServiceWorkerState } from './serviceWorker';

/** What the interface can do with the progressive web app state. */
export interface PwaContextValue {
  sw: ServiceWorkerState;
  online: boolean;
  /** The browser offers to install the application. */
  canInstall: boolean;
  offlineReadyNotice: boolean;
  dismissOfflineReady: () => void;
  dismissInstall: () => void;
  install: () => Promise<void>;
  /** Activates the waiting version and reloads the page. */
  update: () => void;
  dismissUpdate: () => void;
}

export const PwaContext = createContext<PwaContextValue | null>(null);

export function usePwa(): PwaContextValue {
  const context = useContext(PwaContext);
  if (!context) throw new Error('usePwa must be used inside <PwaProvider>');
  return context;
}
