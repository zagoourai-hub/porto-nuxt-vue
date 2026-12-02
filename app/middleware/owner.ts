export default defineNuxtRouteMiddleware(async () => {
  if (useRuntimeConfig().public.demo) return
  try {
    await useRequestFetch()('/api/admin/session')
  } catch {
    return navigateTo('/admin/login')
  }
})
