import portrait from '~/assets/image/developer-anime-v2.png'
import urbanix from '~/assets/image/project-urbanix.png'
import veloce from '~/assets/image/project-veloce.png'
import woodcraft from '~/assets/image/project-woodcraft.png'
import { createDemoSeed } from '~~/shared/demoSeed'
import { assetPath } from '~/utils/assetPath'

export function getDemoSeed() {
  return createDemoSeed([portrait, urbanix, veloce, woodcraft].map(assetPath))
}
