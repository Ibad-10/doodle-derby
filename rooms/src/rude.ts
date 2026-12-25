import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity'

const english = englishDataset.build(),
  decent = ['moby dick', 'dick van dyke', 'shiitake', 'blue tit', 'great tit', 'coal tit'] // things people draw
const matcher = new RegExpMatcher({ ...english, whitelistedTerms: [...(english.whitelistedTerms ?? []), ...decent], ...englishRecommendedTransformers })
/** Words nobody should have to read. English only. Also finds s p a c e d words, but not at the price of blocking a decent sentence. */
export const rude = (text: string) => matcher.hasMatch(text) || (/^([^\s._-][\s._-]+)+[^\s._-]$/.test(text) && matcher.hasMatch(text.replace(/[\s._-]+/g, '')))
