import type { StudyStore } from './types'
import { createApiStore } from './apiStore'
import { createBrowserStore } from './browserStore'

export const store: StudyStore = import.meta.env.VITE_STORAGE === 'browser' ? createBrowserStore() : createApiStore()

export type { StudyStore }
export * from './types'
