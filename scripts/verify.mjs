import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);

async function loadStudy() {
  const scope = { window: {} };
  for (const path of ['assets/catalog.js', 'assets/study.js']) {
    vm.runInNewContext(await readFile(new URL(path, root), 'utf8'), scope);
  }
  return { data: scope.window.HarrisonCatalog, api: scope.window.HarrisonStudy };
}

test('catalog includes every Part II chapter and only valid local source references', async () => {
  const { data } = await loadStudy();
  assert.equal(data.sections.length, 9);
  assert.equal(data.chapters.length, 57);
  assert.deepEqual(Array.from(data.chapters, chapter => chapter.number), Array.from({ length: 57 }, (_, i) => i + 14));
  const foundAnswers = new Set();
  for (const chapter of data.chapters) {
    assert.ok(chapter.summary && chapter.topics.length >= 2, chapter.title);
    assert.ok(existsSync(new URL(chapter.source, root)), chapter.source);
    assert.ok(data.sections.some(section => section.id === chapter.section), chapter.title);
    assert.ok(chapter.case?.explanation && chapter.case.choices.length === 3);
    assert.ok(chapter.case.answer >= 0 && chapter.case.answer < chapter.case.choices.length);
    foundAnswers.add(chapter.case.answer);
    for (const item of [...chapter.topics, chapter.case, ...chapter.figures, ...chapter.tables]) {
      assert.ok(Number.isInteger(item.page) && item.page >= 1 && item.page <= chapter.pages, chapter.title);
      assert.ok(item.endPage === undefined || item.endPage >= item.page && item.endPage <= chapter.pages, chapter.title);
    }
    for (const figure of chapter.figures) {
      assert.ok(figure.label.startsWith('Figure ' + chapter.number + '-'), figure.label);
      assert.ok(existsSync(new URL(figure.image, root)), figure.image);
      assert.ok(existsSync(new URL(figure.preview, root)), figure.preview);
    }
  }
  assert.equal(foundAnswers.size, 3);
  assert.equal(data.chapters[31].number, 45);
  assert.equal(data.chapters[31].pages, 1);
  assert.equal(data.chapters[32].pages, 2);
  assert.ok(data.chapters[51].figures.some(figure => figure.label === 'Figure 65-30'));
});

test('chapter and case links can be deep-linked, with a safe fallback for unknown links', async () => {
  const { api } = await loadStudy();
  assert.equal(api.route('#chapter/65/figures').chapter, 65);
  assert.equal(api.route('#chapter/65/figures').tab, 'figures');
  assert.equal(api.route('#chapter/71').view, 'index');
  assert.equal(api.route('#section/pain').section, 'pain');
  assert.equal(api.route('#saved').view, 'saved');
});

test('search supports exact chapter numbers, topic queries, and section filters', async () => {
  const { api, data } = await loadStudy();
  assert.deepEqual(Array.from(api.find(data.chapters, 'chapter 45'), chapter => chapter.number), [45]);
  assert.equal(api.find(data.chapters, 'dizziness and vertigo')[0].number, 24);
  assert.ok(api.find(data.chapters, 'nociceptor').some(chapter => chapter.number === 14));
  assert.ok(api.find(data.chapters, 'hemoptysis', 'pain').every(chapter => chapter.section === 'pain'));
  assert.equal(api.find(data.chapters, 'zzxyxx').length, 0);
});

test('progress recovery tolerates malformed and stale storage', async () => {
  const { api } = await loadStudy();
  assert.equal(api.progress('{bad json').completed.length, 0);
  const state = api.progress('{"completed":[14,14,100,"16"],"saved":[70],"last":99}');
  assert.deepEqual(Array.from(state.completed), [14]);
  assert.deepEqual(Array.from(state.saved), [70]);
  assert.equal(state.last, null);
});
test('short medical abbreviations exclude accidental substring matches', async () => {
  const { api, data } = await loadStudy();
  const mi = api.find(data.chapters, 'MI');
  assert.ok(mi.some(chapter => chapter.number === 15));
  assert.ok(mi.length < 20, 'MI should match cardiovascular mentions, not ordinary words');
  assert.notEqual(api.find(data.chapters, 'SLE')[0]?.number, 33);
  assert.ok(api.find(data.chapters, 'PE').length < 20, 'PE should not match all chapters');
});
test('every chapter teaches with worked examples, a comparison and recall prompts', async () => {
  const { data } = await loadStudy();
  for (const chapter of data.chapters) {
    assert.ok(chapter.topics.every(topic => topic.text.split(/\n\s*\n/).length >= 2), chapter.title);
    assert.ok(chapter.topics.filter(topic => topic.example).length >= Math.ceil(chapter.topics.length / 2), chapter.title);
    assert.equal(chapter.comparison?.columns.length, 3, chapter.title);
    assert.ok(chapter.comparison.rows.length >= 3 && chapter.comparison.rows.every(row => row.length === 3), chapter.title);
    assert.ok(chapter.recall?.length >= 2 && chapter.recall.every(item => item.prompt && item.answer), chapter.title);
  }
  assert.match(data.chapters[0].topics.map(topic => topic.text).join(' '), /A-delta/);
  assert.ok(data.chapters[51].figures.some(figure => figure.label === 'Figure 65-7' && figure.focused));
});
