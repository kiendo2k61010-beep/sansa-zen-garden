import { LANDMARKS } from '../shared/world';
import { t } from './i18n';

const translated: Record<string, readonly [string, string]> = {
  temple: ['Main hall', '대웅전'],
  garden: ['Lotus garden', '연꽃 정원'],
  forest: ['Quiet woods', '고요한 숲'],
  bath: ['Bathhouse', '목욕탕'],
  market: ['Craft fair', '장터'],
  bell: ['Temple bell', '범종각'],
  lantern: ['Lotus pond', '연못'],
  entrance: ['Mountain gate', '산문'],
  wishes: ['Wish garden', '소원등 정원'],
  reflection: ['Reflection court', '마음뜰'],
  pagoda: ['Pagoda', '불탑'],
  moonlight: ['Moon court', '달빛 마당'],
  bamboo: ['Bamboo grove', '대나무 숲'],
  mountain: ['Mountain lookout', '산중 정자'],
  stone: ['Rock garden', '돌 정원'],
  cherry: ['Cherry grove', '벚꽃 동산'],
  tea: ['Tea pavilion', '찻집'],
  lake: ['Lotus bridge', '연화교'],
};
export function landmarkName(p: (typeof LANDMARKS)[number]) {
  return t(p.name, ...translated[p.id]!);
}
