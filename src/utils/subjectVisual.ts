export type SubjectVisualKind = 'portal' | 'geography' | 'mathematics' | 'physics' | 'chemistry' | 'biology' | 'history' | 'language' | 'computing' | 'commerce' | 'general';

export function subjectVisualKind(subject: string): SubjectVisualKind {
  const s = subject.toLowerCase().trim();
  if (s === 'portal') return 'portal';
  if (/geograph|भूगोल/.test(s)) return 'geography';
  if (/math|geometry|algebra|गणित|भूमिती/.test(s)) return 'mathematics';
  if (/physic|भौतिक/.test(s)) return 'physics';
  if (/chemistr|रसायन/.test(s)) return 'chemistry';
  if (/biolog|botany|zoolog|जीवशास्त्र|जीवविज्ञान/.test(s)) return 'biology';
  if (/history|civic|political|इतिहास|नागरिक/.test(s)) return 'history';
  if (/english|hindi|marathi|sanskrit|language|हिंदी|मराठी|इंग्रजी|संस्कृत/.test(s)) return 'language';
  if (/computer|informat|coding|programming|\bit\b|संगणक/.test(s)) return 'computing';
  if (/commerce|account|econom|business/.test(s)) return 'commerce';
  if (/science|विज्ञान/.test(s)) return 'physics';
  return 'general';
}
