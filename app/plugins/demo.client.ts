import { demoStorageKey } from '~~/shared/demo'

export default defineNuxtPlugin((nuxtApp) => {
  if (!useRuntimeConfig().public.demo) return
  window.addEventListener('storage', (event) => {
    if (event.key === demoStorageKey || event.key === null) nuxtApp.runWithContext(() => refreshNuxtData())
  })
})
