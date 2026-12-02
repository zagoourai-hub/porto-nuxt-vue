import { z } from 'zod'
import { experienceSchema, idSchema, listSchema, localeSchema, profileSchema, projectSchema, resumeSchema, skillSchema, versionSchema } from './portfolio.ts'
import type { Locale } from './portfolio.ts'

export const demoStorageKey = 'portfolio-demo-v1'
const metadata = { id: idSchema, version: z.number().int().positive(), status: z.enum(['DRAFT', 'PUBLISHED']), publishedSlug: z.string().optional() }
const recordSchema = z.discriminatedUnion('resource', [
  z.object({ ...metadata, resource: z.literal('profile'), content: profileSchema.omit({ version: true }) }),
  z.object({ ...metadata, resource: z.literal('projects'), content: projectSchema }),
  z.object({ ...metadata, resource: z.literal('experiences'), content: experienceSchema }),
  z.object({ ...metadata, resource: z.literal('skills'), content: skillSchema }),
  z.object({ ...metadata, resource: z.literal('resume'), content: resumeSchema.omit({ version: true }) })
])
const mediaSchema = z.object({
  id: idSchema, kind: z.enum(['IMAGE', 'PDF']), state: z.literal('READY'), byteSize: z.number().int().nonnegative(),
  url: z.string().max(3_000_000).regex(/^(?:\/(?:_nuxt|demo)\/[^\s]+|data:(?:image\/(?:png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+)$/)
})
export const demoStateSchema = z.object({ records: z.array(recordSchema).max(1000), media: z.array(mediaSchema).max(100) })
export type DemoState = z.infer<typeof demoStateSchema>
type DemoRecord = DemoState['records'][number]
export type DemoMedia = DemoState['media'][number]
type DemoStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export interface DemoOptions { method?: string, query?: Record<string, unknown>, body?: unknown }

export function demoError(message: string, statusCode = 422): never {
  throw Object.assign(new Error(message), { statusCode, data: { error: { message } } })
}

export function readDemo(storage: DemoStorage, seed: DemoState): DemoState {
  let raw: string | null
  try {
    raw = storage.getItem(demoStorageKey)
  } catch {
    return demoError('Penyimpanan browser tidak tersedia. Izinkan penyimpanan situs untuk mencoba demo.')
  }
  if (!raw) return structuredClone(seed)
  try {
    const state = demoStateSchema.parse(JSON.parse(raw))
    // Bundled asset hashes may change on redeploy; keep saved references on current assets.
    for (const media of state.media) media.url = seed.media.find(item => item.id === media.id)?.url ?? media.url
    return state
  } catch {
    return demoError('Data demo tidak valid. Gunakan Reset demo untuk memulihkan data contoh.')
  }
}

export function writeDemo(storage: DemoStorage, state: DemoState) {
  const value = JSON.stringify(demoStateSchema.parse(state))
  try {
    storage.setItem(demoStorageKey, value)
  } catch {
    demoError('Penyimpanan browser penuh atau diblokir. Hapus media demo atau reset demo, lalu coba lagi.')
  }
}

function adminRow(row: DemoRecord) {
  const content = row.content
  return { id: row.id, version: row.version, status: row.resource === 'skills' ? undefined : row.status, ...content,
    ...('translations' in content ? { translations: Object.entries(content.translations).map(([locale, value]) => ({ locale, ...value })) } : {}) }
}

function paginate<T>(items: T[], query: Record<string, unknown>) {
  const { page, pageSize } = listSchema.parse({ page: query.page, pageSize: query.pageSize })
  return { data: items.slice((page - 1) * pageSize, page * pageSize), meta: { total: items.length, page, pageSize } }
}

export function publicDemo(state: DemoState, resource: string, slug: string | undefined, query: Record<string, unknown>, mediaUrl: (media: DemoMedia) => string) {
  const locale = localeSchema.parse(query.locale ?? 'id')
  const records = state.records.filter(row => row.status === 'PUBLISHED').sort((a, b) => ('position' in a.content ? a.content.position : 0) - ('position' in b.content ? b.content.position : 0))
  const file = (id: string | null) => {
    const media = state.media.find(item => item.id === id)
    return media ? mediaUrl(media) : null
  }
  const profile = records.find(row => row.resource === 'profile')
  const resume = records.find(row => row.resource === 'resume')
  const projects = records.filter(row => row.resource === 'projects')
  if (resource === 'projects' && slug) {
    const row = projects.find(row => row.content.slug === slug)
    if (!row) return demoError('Proyek tidak ditemukan.', 404)
    const content = row.content
    return { data: { id: row.id, slug: content.slug, technologies: content.technologies, demoUrl: content.demoUrl, repositoryUrl: content.repositoryUrl, ...content.translations[locale], images: content.images.map(image => ({ url: file(image.mediaId), alt: locale === 'id' ? image.altId : image.altEn })) } }
  }
  const projectList = projects.filter(row => query.featured === undefined || row.content.featured === (String(query.featured) === 'true')).map(({ id, content }) => ({ id, slug: content.slug, ...content.translations[locale], technologies: content.technologies, featured: content.featured, position: content.position, cover: content.images[0] ? { url: file(content.images[0].mediaId), alt: locale === 'id' ? content.images[0].altId : content.images[0].altEn } : null }))
  if (resource === 'projects') return paginate(projectList, query)
  const experiences = records.filter(row => row.resource === 'experiences').map(({ id, content }) => ({ id, company: content.company, startDate: content.startDate, endDate: content.endDate, ...content.translations[locale] }))
  const skills = records.filter(row => row.resource === 'skills').map(({ id, content }) => ({ id, ...content }))
  const downloadUrl = resume ? file(resume.content.translations[locale].mediaId) : null
  return { data: {
    profile: profile ? { name: profile.content.name, email: profile.content.email, linkedinUrl: profile.content.linkedinUrl, ...profile.content.translations[locale], photoUrl: file(profile.content.photoId) } : null,
    projects: paginate(projectList.filter(item => item.featured), { pageSize: 6 }),
    experiences: paginate(experiences, { pageSize: 100 }), skills, resume: downloadUrl ? { downloadUrl } : null
  } }
}

function validateMedia(state: DemoState, row: DemoRecord) {
  const content = row.content
  const ids = row.resource === 'profile' ? [row.content.photoId].filter(Boolean) : row.resource === 'projects' ? row.content.images.map(image => image.mediaId) : row.resource === 'resume' ? Object.values(row.content.translations).map(value => value.mediaId).filter(Boolean) : []
  const kind = 'images' in content || 'photoId' in content ? 'IMAGE' : 'PDF'
  if (ids.some(id => !state.media.some(media => media.id === id && media.kind === kind))) demoError('Pilih media yang tersedia dan sesuai jenisnya.')
}

function validatePublication(row: DemoRecord) {
  const content = row.content
  const missingTranslation = 'translations' in content && Object.values(content.translations).some(value => Object.values(value).some(field => typeof field !== 'string' || !field.trim()))
  const missingFields = row.resource === 'profile'
    ? !row.content.name || !row.content.email || !row.content.linkedinUrl || !row.content.photoId
    : row.resource === 'projects'
      ? !row.content.technologies.length || !row.content.images.length || row.content.images.some(image => !image.altId.trim() || !image.altEn.trim())
      : row.resource === 'experiences' ? !row.content.company : false
  if (missingTranslation || missingFields) demoError('Lengkapi seluruh field wajib dan kedua bahasa sebelum publikasi.')
}

export function mutateDemo(state: DemoState, resource: string, id: string | undefined, action: string | undefined, options: DemoOptions) {
  const singleton = resource === 'profile' || resource === 'resume'
  const current = state.records.find(row => row.resource === resource && (singleton || row.id === id))
  const input = z.record(z.string(), z.unknown()).parse(options.body)
  if (current && (versionSchema.parse({ version: input.version }).version !== current.version || (current.status === 'PUBLISHED' && action !== 'unpublish' && resource !== 'skills'))) demoError('Konten berubah atau masih dipublikasikan. Muat ulang; unpublish sebelum mengedit.', 409)
  if ((id || singleton) && !current) demoError('Konten tidak ditemukan.', 404)
  if (options.method === 'DELETE') {
    if (singleton || !current) demoError('Konten tidak dapat dihapus.')
    state.records = state.records.filter(row => row !== current)
    return { data: null }
  }
  if (action) {
    if (!current || !['publish', 'unpublish'].includes(action) || options.method !== 'POST') demoError('Operasi tidak tersedia.', 404)
    if (action === 'publish') {
      validateMedia(state, current)
      validatePublication(current)
    }
    if (current.status === (action === 'publish' ? 'PUBLISHED' : 'DRAFT')) demoError('Status konten berubah. Muat ulang halaman.', 409)
    current.status = action === 'publish' ? 'PUBLISHED' : 'DRAFT'
    current.version++
    if (current.resource === 'projects' && action === 'publish') current.publishedSlug = current.content.slug
    return { data: adminRow(current) }
  }
  if (!['PUT', 'POST'].includes(options.method ?? '')) demoError('Operasi tidak tersedia.', 405)
  const { version: _, ...content } = input
  const row = recordSchema.parse({ resource, id: current?.id ?? crypto.randomUUID(), version: (current?.version ?? 0) + 1, status: resource === 'skills' ? 'PUBLISHED' : 'DRAFT', publishedSlug: current?.publishedSlug, content })
  validateMedia(state, row)
  if (row.resource === 'projects') {
    if (current?.publishedSlug && current.publishedSlug !== row.content.slug) demoError('Slug proyek yang pernah dipublikasikan tidak dapat diubah.', 409)
    if (state.records.some(item => item.resource === 'projects' && item.id !== row.id && item.content.slug === row.content.slug)) demoError('Slug proyek sudah digunakan.', 409)
  }
  state.records = [...state.records.filter(item => item.id !== row.id), row]
  return { data: adminRow(row) }
}

export function demoRequest(state: DemoState, path: string, options: DemoOptions, mediaUrl: (media: DemoMedia) => string) {
  const [, api, audience, resource, id, action] = path.split('/')
  if (api !== 'api') return demoError('Rute demo tidak tersedia.', 404)
  const query = options.query ?? {}
  if (audience === 'public' && ['portfolio', 'projects'].includes(resource ?? '')) return publicDemo(state, resource!, id, query, mediaUrl)
  if (audience !== 'admin') return demoError('Rute demo tidak tersedia.', 404)
  if (resource === 'overview') return { data: { projects: state.records.filter(row => row.resource === 'projects').length, drafts: state.records.filter(row => row.resource === 'projects' && row.status === 'DRAFT').length, experiences: state.records.filter(row => row.resource === 'experiences').length, skills: state.records.filter(row => row.resource === 'skills').length, media: state.media.length } }
  if (options.method && options.method !== 'GET') return mutateDemo(state, resource ?? '', ['profile', 'resume'].includes(resource ?? '') ? undefined : id, ['profile', 'resume'].includes(resource ?? '') ? id : action, options)
  if (resource === 'media') return paginate(state.media, query)
  const records = state.records.filter(row => row.resource === resource).sort((a, b) => ('position' in a.content ? a.content.position : 0) - ('position' in b.content ? b.content.position : 0))
  if (id || ['profile', 'resume'].includes(resource ?? '')) {
    const row = records.find(row => !id || row.id === id)
    if (!row) return demoError('Konten tidak ditemukan.', 404)
    return { data: adminRow(row) }
  }
  return paginate(records.map(adminRow), query)
}

export function deleteDemoMedia(state: DemoState, id: string) {
  const referenced = state.records.some(row => row.resource === 'profile' ? row.content.photoId === id : row.resource === 'projects' ? row.content.images.some(image => image.mediaId === id) : row.resource === 'resume' ? Object.values(row.content.translations).some(value => value.mediaId === id) : false)
  if (referenced) demoError('Media masih digunakan oleh konten. Lepaskan referensinya sebelum menghapus.', 409)
  state.media = state.media.filter(item => item.id !== id)
}

export async function uploadDemoMedia(body: unknown): Promise<DemoMedia> {
  if (!(body instanceof FormData)) return demoError('Pilih file untuk diunggah.')
  const kind = z.enum(['IMAGE', 'PDF']).parse(body.get('kind'))
  const file = body.get('file')
  if (!(file instanceof File) || !file.size || file.size > 1024 * 1024) return demoError('Demo menerima file berukuran maksimal 1 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const signature = String.fromCharCode(...bytes.slice(0, 12))
  const mime = signature.startsWith('%PDF-') ? 'application/pdf' : bytes[0] === 0x89 && signature.slice(1, 8) === 'PNG\r\n\x1a\n' ? 'image/png' : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg' : signature.startsWith('RIFF') && signature.slice(8) === 'WEBP' ? 'image/webp' : ''
  if (!mime || (kind === 'PDF') !== (mime === 'application/pdf') || mime !== file.type) return demoError('Gunakan gambar JPEG, PNG, WebP, atau PDF yang valid sesuai jenis media.')
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return { id: crypto.randomUUID(), kind, state: 'READY', byteSize: file.size, url: `data:${mime};base64,${btoa(binary)}` }
}

export function demoTranslation<T>(id: T, en: T): Record<Locale, T> {
  return { id, en }
}
