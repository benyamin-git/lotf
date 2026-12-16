import type { ProfileRow } from './profiles'

export interface AppVariables {
  deviceToken?: string
  profile?: ProfileRow
}

export type AppEnv = {
  Bindings: import('./env').Env
  Variables: AppVariables
}
