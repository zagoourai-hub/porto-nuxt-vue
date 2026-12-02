import { z } from 'zod'
import { getDemoSeed } from '~/data/demo'
import { deleteDemoMedia, demoError, demoRequest, readDemo, uploadDemoMedia, writeDemo } from '~~/shared/demo'
import type { DemoMedia, DemoOptions } from '~~/shared/demo'

const mediaUrls = new Map<string, string>()

export function demoMediaUrl(media: DemoMedia) {
  if (!media.url.startsWith('data:')) return media.url
  let url = mediaUrls.get(media.url)
  if (!url) {
    const bytes = Uint8Array.from(atob(media.url.split(',')[1]!), character => character.charCodeAt(0))
    url = URL.createObjectURL(new Blob([bytes], { type: media.url.slice(5, media.url.indexOf(';')) }))
    mediaUrls.set(media.url, url)
  }
  return url
}

export function demoFileUrl(id: string) {
  const media = readDemo(localStorage, getDemoSeed()).media.find(item => item.id === id)
  return media ? demoMediaUrl(media) : ''
}

export async function demoFetch<T>(path: string, options: DemoOptions = {}): Promise<T> {
  try {
    // Read again after file conversion so another tab's completed edits are preserved.
    const upload = path === '/api/admin/media' && options.method === 'POST' ? await uploadDemoMedia(options.body) : null
    const state = readDemo(localStorage, getDemoSeed())
    let response: unknown
    if (upload) {
      state.media.push(upload)
      response = { data: upload }
    } else if (path.startsWith('/api/admin/media/') && options.method === 'DELETE') {
      deleteDemoMedia(state, path.split('/')[4]!)
      response = { data: null }
    } else response = demoRequest(state, path, options, demoMediaUrl)
    if (options.method && options.method !== 'GET') writeDemo(localStorage, state)
    return response as T
  } catch (error) {
    if (error instanceof z.ZodError) return demoError(error.issues[0]?.message ?? 'Input tidak valid.')
    throw error
  }
}
