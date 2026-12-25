import { useSyncExternalStore } from 'react'

export const useWorkspace = (workspace) => useSyncExternalStore(workspace.subscribe, workspace.getState)
