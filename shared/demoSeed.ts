import { demoStateSchema, demoTranslation } from './demo.ts'

export function createDemoSeed(images: string[]) {
  const id = (index: number) => `${String(index).padStart(8, '0')}-0000-4000-8000-000000000000`
  const titles = ['Urbanix', 'Veloce', 'Woodcraft']
  return demoStateSchema.parse({
    media: [
      ...images.map((url, index) => ({ id: id(index + 1), kind: 'IMAGE', state: 'READY', byteSize: 0, url })),
      ...(['id', 'en'] as const).map((locale, index) => ({ id: id(index + 5), kind: 'PDF', state: 'READY', byteSize: 0, url: `/demo/cv-${locale}.pdf` }))
    ],
    records: [
      { resource: 'profile', id: id(10), version: 1, status: 'PUBLISHED', content: {
        name: 'Alex Morgan (Demo)', email: 'hello@example.com', linkedinUrl: 'https://www.linkedin.com/', photoId: id(1),
        translations: demoTranslation(
          { role: 'Full Stack Developer', summary: 'Profil contoh developer yang membangun pengalaman web modern, responsif, dan mudah digunakan.', photoAlt: 'Ilustrasi developer untuk demo portfolio' },
          { role: 'Full Stack Developer', summary: 'A sample developer profile building modern, responsive, and accessible web experiences.', photoAlt: 'Developer illustration for the portfolio demo' })
      } },
      ...titles.map((title, index) => ({ resource: 'projects', id: id(20 + index), version: 1, status: 'PUBLISHED', publishedSlug: `contoh-${title.toLowerCase()}`, content: {
        slug: `contoh-${title.toLowerCase()}`, technologies: ['Nuxt.js', 'Vue.js', 'Tailwind CSS'], demoUrl: null, repositoryUrl: null, featured: true, position: index,
        translations: demoTranslation(
          { title: `${title} — Contoh`, summary: `Eksplorasi desain dan pengembangan website ${title}. Proyek ini adalah contoh untuk demo portfolio.`, role: 'UI Designer & Web Developer', outcome: 'Antarmuka responsif dengan navigasi yang jelas dan pengalaman pengguna yang konsisten. Hasil ini merupakan ilustrasi studi kasus.' },
          { title: `${title} — Sample`, summary: `A design and development exploration for ${title}. This is a sample portfolio project.`, role: 'UI Designer & Web Developer', outcome: 'A responsive interface with clear navigation and a consistent user experience. This is an illustrative case study.' }),
        images: [{ mediaId: id(index + 2), position: 0, altId: `Tampilan proyek ${title}`, altEn: `${title} project preview` }]
      } })),
      ...['Studio Digital Contoh', 'Tim Produk Contoh', 'Proyek Mandiri'].map((company, index) => ({ resource: 'experiences', id: id(30 + index), version: 1, status: 'PUBLISHED', content: {
        company, startDate: `${2023 - index * 2}-01-01`, endDate: index ? `${2024 - index * 2}-12-31` : null, position: index,
        translations: demoTranslation(
          { role: index ? 'Frontend Developer (Contoh)' : 'Full Stack Developer (Contoh)', description: 'Mengembangkan antarmuka responsif dan berkolaborasi dengan tim desain. Pengalaman ini merupakan data contoh.' },
          { role: index ? 'Frontend Developer (Sample)' : 'Full Stack Developer (Sample)', description: 'Building responsive interfaces and collaborating with the design team. This experience is sample data.' })
      } })),
      ...['Nuxt.js', 'Vue.js', 'TypeScript', 'Tailwind CSS', 'Git'].map((name, position) => ({ resource: 'skills', id: id(40 + position), version: 1, status: 'PUBLISHED', content: { name, position } })),
      { resource: 'resume', id: id(50), version: 1, status: 'PUBLISHED', content: { translations: demoTranslation({ mediaId: id(5) }, { mediaId: id(6) }) } }
    ]
  })
}
