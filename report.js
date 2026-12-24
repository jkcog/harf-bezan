// Turns a checker's answers into text to send back. No DOM, so tests can use it.
const WORDS = { odd: 'odd', wrong: 'WRONG', voice: 'voice is wrong' };

export function report(lessons, saved, linesOf) {
  const parts = [];
  for (const lesson of lessons) {
    const lines = linesOf(lesson).filter(s => saved[s.id]);
    if (!lines.length) continue;
    const bad = lines.filter(s => saved[s.id].said !== 'fine');
    parts.push(`${lesson.id} ${lesson.title}: ${lines.length} checked, ${bad.length} to look at`);
    for (const s of bad) parts.push(`- ${s.id} ${s.fa} (${s.fin}): ${WORDS[saved[s.id].said]}${saved[s.id].note ? `. ${saved[s.id].note}` : ''}`);
  }
  return parts.length ? parts.join('\n') : 'Nothing checked yet.';
}
