import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoRequest, demoStateSchema, demoStorageKey, deleteDemoMedia, readDemo, uploadDemoMedia, writeDemo } from '../shared/demo.ts'
import { createDemoSeed } from '../shared/demoSeed.ts'

const seed = () => createDemoSeed(['/demo/portrait.png', '/demo/urbanix.png', '/demo/veloce.png', '/demo/woodcraft.png'])
const request = (state, path, options = {}) => demoRequest(state, path, options, media => media.url)
const storage = () => {
  const values = new Map()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
}

test('seed supports bilingual portfolio, project details, media and overview', () => {
  const state = seed()
  for (const locale of ['id', 'en']) {
    const portfolio = request(state, '/api/public/portfolio', { query: { locale } }).data
    assert.equal(portfolio.projects.data.length, 3)
    assert.equal(portfolio.experiences.data.length, 3)
    assert.equal(portfolio.skills.length, 5)
    assert.equal(portfolio.resume.downloadUrl, `/demo/cv-${locale}.pdf`)
    const project = request(state, '/api/public/projects/contoh-urbanix', { query: { locale } }).data
    assert.match(project.title, locale === 'id' ? /Contoh/ : /Sample/)
    assert.equal(project.images[0].url, '/demo/urbanix.png')
  }
  assert.equal(request(state, '/api/admin/overview').data.projects, 3)
  assert.equal(request(state, '/api/admin/media').data.length, 6)
})

test('draft changes survive reload and affect public content only after publish; reset restores seed', () => {
  const state = seed(), local = storage()
  const profile = state.records.find(row => row.resource === 'profile')
  assert.throws(() => request(state, '/api/admin/profile', { method: 'PUT', body: { ...profile.content, version: 1 } }), /unpublish/)
  request(state, '/api/admin/profile/unpublish', { method: 'POST', body: { version: 1 } })
  const content = { ...profile.content, name: 'Nama Demo Baru', version: 2 }
  request(state, '/api/admin/profile', { method: 'PUT', body: content })
  writeDemo(local, state)
  const reloaded = readDemo(local, seed())
  assert.equal(request(reloaded, '/api/admin/profile').data.name, content.name)
  assert.equal(request(reloaded, '/api/public/portfolio').data.profile, null)
  request(reloaded, '/api/admin/profile/publish', { method: 'POST', body: { version: 3 } })
  assert.equal(request(reloaded, '/api/public/portfolio').data.profile.name, content.name)
  local.removeItem(demoStorageKey)
  assert.equal(request(readDemo(local, seed()), '/api/admin/profile').data.name, 'Alex Morgan (Demo)')
})

test('CRUD, sorting, pagination and stale versions work without a backend', () => {
  const state = seed()
  const created = request(state, '/api/admin/skills', { method: 'POST', body: { name: 'Testing', position: 99 } }).data
  assert.equal(request(state, '/api/public/portfolio').data.skills.at(-1).name, 'Testing')
  request(state, `/api/admin/skills/${created.id}`, { method: 'PUT', body: { name: 'Updated', position: 0, version: 1 } })
  assert.throws(() => request(state, `/api/admin/skills/${created.id}`, { method: 'DELETE', body: { version: 1 } }), /Konten berubah/)
  request(state, `/api/admin/skills/${created.id}`, { method: 'DELETE', body: { version: 2 } })
  assert.equal(request(state, '/api/admin/overview').data.skills, 5)
  const list = request(state, '/api/public/projects', { query: { page: 2, pageSize: 2 } })
  assert.equal(list.data.length, 1)
  assert.equal(list.meta.total, 3)
})

test('publication requires bilingual content and correct media; slugs remain unique and stable', () => {
  const state = seed()
  const project = state.records.find(row => row.resource === 'projects')
  assert.throws(() => request(state, '/api/admin/projects', { method: 'POST', body: project.content }), /Slug proyek sudah/)
  const content = structuredClone(project.content)
  content.slug = 'new-project'
  content.translations.en.title = ''
  const created = request(state, '/api/admin/projects', { method: 'POST', body: content }).data
  assert.throws(() => request(state, `/api/admin/projects/${created.id}/publish`, { method: 'POST', body: { version: 1 } }), /kedua bahasa/)
  assert.throws(() => request(state, '/api/public/projects/new-project'), /tidak ditemukan/)
  request(state, `/api/admin/projects/${project.id}/unpublish`, { method: 'POST', body: { version: 1 } })
  assert.throws(() => request(state, `/api/admin/projects/${project.id}`, { method: 'PUT', body: { ...project.content, slug: 'changed-slug', version: 2 } }), /tidak dapat diubah/)
  content.images[0].mediaId = state.media.find(item => item.kind === 'PDF').id
  content.slug = 'wrong-media'
  assert.throws(() => request(state, '/api/admin/projects', { method: 'POST', body: content }), /jenisnya/)
  assert.throws(() => deleteDemoMedia(state, project.content.images[0].mediaId), /masih digunakan/)
})

test('invalid storage, unsafe URLs and quota failures are explicit and preserve saved data', () => {
  const local = storage()
  writeDemo(local, seed())
  const previous = local.getItem(demoStorageKey)
  assert.throws(() => writeDemo({ ...local, setItem: () => {
    throw new Error('QuotaExceededError')
  } }, seed()), /penuh atau diblokir/)
  assert.equal(local.getItem(demoStorageKey), previous)
  local.setItem(demoStorageKey, '{broken')
  assert.throws(() => readDemo(local, seed()), /Reset demo/)
  const invalid = seed()
  invalid.media[0].url = 'javascript:alert(1)'
  assert.equal(demoStateSchema.safeParse(invalid).success, false)
  const project = seed().records.find(row => row.resource === 'projects').content
  project.demoUrl = 'javascript:alert(1)'
  assert.throws(() => request(seed(), '/api/admin/projects', { method: 'POST', body: project }))
})

test('uploads persist locally and reject oversized files, mismatched types and SVG', async () => {
  const body = new FormData()
  body.set('kind', 'IMAGE')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS2kAAAAASUVORK5CYII=', 'base64')
  body.set('file', new File([png], 'demo.png', { type: 'image/png' }))
  const media = await uploadDemoMedia(body)
  const state = seed(), local = storage()
  state.media.push(media)
  writeDemo(local, state)
  assert.equal(readDemo(local, seed()).media.at(-1).url, `data:image/png;base64,${png.toString('base64')}`)
  deleteDemoMedia(state, media.id)
  assert.equal(state.media.length, 6)
  body.set('kind', 'PDF')
  await assert.rejects(uploadDemoMedia(body), /sesuai jenis/)
  body.set('kind', 'IMAGE')
  body.set('file', new File(['<svg onload="alert(1)"/>'], 'bad.png', { type: 'image/png' }))
  await assert.rejects(uploadDemoMedia(body), /valid/)
  body.set('file', new File([new Uint8Array(1024 * 1024 + 1)], 'large.png', { type: 'image/png' }))
  await assert.rejects(uploadDemoMedia(body), /maksimal 1 MB/)
})

test('saved sample media follows the current build asset URLs', () => {
  const local = storage(), nextSeed = seed()
  writeDemo(local, seed())
  nextSeed.media[0].url = '/_nuxt/portrait-new-hash.png'
  assert.equal(readDemo(local, nextSeed).media[0].url, '/_nuxt/portrait-new-hash.png')
})
