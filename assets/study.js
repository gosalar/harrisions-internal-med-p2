(() => {
  'use strict';

  const { chapters, sections } = window.HarrisonCatalog;
  const chapterNumbers = new Set(chapters.map(chapter => chapter.number));
  const sectionIds = new Set(sections.map(section => section.id));
  const chapterTabs = new Set(['lesson', 'case', 'figures', 'source']);
  const aliases = {
    af: 'atrial fibrillation', aki: 'acute kidney injury', ards: 'acute respiratory distress syndrome',
    fuo: 'fever of unknown origin', gib: 'gastrointestinal bleeding', hf: 'heart failure',
    mi: 'myocardial infarction', pe: 'pulmonary embolism', sle: 'systemic lupus erythematosus',
  };
  const stopWords = new Set(['and', 'of', 'the', 'with', 'to', 'in']);
  const normalize = value => String(value ?? '').normalize('NFKD')
    .replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const containsPhrase = (text, phrase) => ` ${text} `.includes(` ${phrase} `);
  const searchable = chapters.map(chapter => {
    const title = normalize(chapter.title);
    const section = sections.find(item => item.id === chapter.section);
    const headline = normalize([title, chapter.summary, ...chapter.focus, section.title, section.short].join(' '));
    const details = normalize([
      ...chapter.topics.flatMap(topic => [topic.title, topic.text]),
      ...[...chapter.figures, ...chapter.tables].flatMap(item => [item.label, item.description]),
    ].join(' '));
    return { chapter, title, headline, details };
  });

  function route(hash) {
    const [view, target, tab, extra] = hash.replace(/^#/, '').split('/');
    if (view === 'chapter' && /^\d{2}$/.test(target) && chapterNumbers.has(Number(target)) && !extra) {
      return { view, chapter: Number(target), tab: chapterTabs.has(tab) ? tab : 'lesson' };
    }
    if (view === 'section' && sectionIds.has(target) && !tab) {
      return { view: 'index', section: target };
    }
    return { view: view === 'saved' && !target ? 'saved' : 'index' };
  }

  function find(chapterList, query, section) {
    const candidates = chapterList.filter(chapter => !section || chapter.section === section);
    const text = normalize(query);
    if (!text) return candidates;
    const chapterMatch = /^(?:chapter |ch )?(\d{1,3})$/.exec(text);
    if (chapterMatch) return candidates.filter(chapter => chapter.number === Number(chapterMatch[1]));

    const words = text.split(' ').filter(word => !stopWords.has(word));
    if (!words.length) return candidates;
    const allowed = new Set(candidates.map(chapter => chapter.number));
    const terms = words.map(word => ({ word, variant: Object.hasOwn(aliases, word) ? aliases[word] : '' }));

    function matches(text, { word, variant }) {
      return containsPhrase(text, word) || (variant && containsPhrase(text, variant)) ||
        (word.length >= 4 && !variant && ` ${text}`.includes(` ${word}`));
    }

    return searchable
      .filter(entry => allowed.has(entry.chapter.number))
      .map(entry => {
        const weights = terms.map(term => matches(entry.title, term) ? 6 :
          matches(entry.headline, term) ? 3 : matches(entry.details, term) ? 1 : 0);
        const phraseBonus = containsPhrase(entry.title, text) ? 12 : 0;
        return { chapter: entry.chapter, score: weights.every(Boolean) ? weights.reduce((sum, score) => sum + score, phraseBonus) : 0 };
      })
      .filter(entry => entry.score > 0)
      .sort((first, second) => second.score - first.score || first.chapter.number - second.chapter.number)
      .map(entry => entry.chapter);
  }

  function progress(raw) {
    let state;
    try {
      state = JSON.parse(raw) || {};
    } catch {
      state = {};
    }
    const valid = entries => Array.isArray(entries) ? [...new Set(entries.filter(number => chapterNumbers.has(number)))] : [];
    return {
      saved: valid(state.saved),
      completed: valid(state.completed),
      last: chapterNumbers.has(state.last) ? state.last : null,
    };
  }

  window.HarrisonStudy = { route, find, progress };
})();
