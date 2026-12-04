(function atlas() {
  'use strict';

  const { chapters, sections } = window.HarrisonCatalog;
  const { route, find, progress } = window.HarrisonStudy;
  const main = document.getElementById('main-content');
  const dialog = document.getElementById('figure-dialog');
  const storageKey = 'harrisons-atlas-part2';
  const byNumber = new Map(chapters.map(chapter => [chapter.number, chapter]));
  const bySection = new Map(sections.map(section => [section.id, section]));
  const answers = new Map();
  const painSequence = [
    {
      key: 'first', label: 'First sensation', title: 'A sharp sting you can point to',
      text: 'A-delta fibers have a thin coat of myelin, which helps their signals travel faster. They carry the early, sharp component of pain from the fingertip.',
    },
    {
      key: 'second', label: 'Later sensation', title: 'A lingering burn with less distinct edges',
      text: 'C fibers lack myelin and conduct more slowly. Their signals contribute to the burning or aching component you feel after the initial sting.',
    },
  ];
  let state = loadState();
  let query = '';
  let current;
  let figureIndex = 0;
  let lastFigureTrigger;

  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const icon = (name, classes = '') => `<svg class="icon ${classes}" aria-hidden="true" viewBox="0 0 24 24"><use href="#${name}"></use></svg>`;
  const chapterUrl = (number, tab) => `#chapter/${number}${tab && tab !== 'lesson' ? `/${tab}` : ''}`;
  const sectionUrl = id => `#section/${id}`;
  const rawPdfUrl = (chapter, page = 1) => `${chapter.source}#page=${page}`;
  const sourceLink = (chapter, page, label = `PDF p. ${page}`, classes = 'source-link') =>
    `<a class="${classes}" href="${rawPdfUrl(chapter, page)}" target="_blank" rel="noopener" aria-label="${escape(label)} (opens PDF in a new tab)">${icon('file')}${escape(label)}</a>`;
  const accent = section => `style="--section-accent:${section.color}"`;
  const range = (start, end) => end > start ? `${start}–${end}` : String(start);
  const itemCount = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

  function loadState() {
    try {
      return progress(localStorage.getItem(storageKey));
    } catch {
      return progress(null);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Keep the current session usable if the browser blocks storage.
    }
  }

  function announce(text) {
    document.getElementById('announcement').textContent = text;
  }

  function updateNavigation() {
    const savedCount = document.getElementById('saved-count');
    savedCount.textContent = state.saved.length;
    savedCount.hidden = state.saved.length === 0;
    document.getElementById('nav-index').toggleAttribute('data-current', current.view !== 'saved');
    document.getElementById('nav-saved').toggleAttribute('data-current', current.view === 'saved');
    for (const id of ['nav-index', 'nav-saved']) {
      const link = document.getElementById(id);
      if (link.hasAttribute('data-current')) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const progressText = document.getElementById('progress-text');
    if (progressText) {
      progressText.textContent = `${state.completed.length} of ${chapters.length} studied`;
      document.getElementById('progress-meter').value = state.completed.length;
    }
    const resume = document.getElementById('resume-link');
    if (resume && state.last) {
      resume.href = chapterUrl(state.last);
      resume.hidden = false;
      resume.querySelector('span').textContent = `Resume chapter ${state.last}`;
    }
  }

  function saveButton(chapter, withText = false) {
    const active = state.saved.includes(chapter.number);
    return `<button class="${withText ? 'button button-hero' : 'save-card'}" type="button" data-action="save" data-chapter="${chapter.number}" aria-label="${withText ? 'Save chapter' : `Save chapter ${chapter.number}`}" aria-pressed="${active}" title="${active ? 'Remove from saved chapters' : 'Save chapter'}">${icon('bookmark')}${withText ? `<span>${active ? 'Saved' : 'Save chapter'}</span>` : ''}</button>`;
  }

  function hero() {
    return `<section class="feature" aria-labelledby="atlas-title">
      <div class="feature-copy">
        <p class="kicker"><span></span> PART II <span class="kicker-separator"></span> HARRISON’S 22<span class="edition">e</span></p>
        <h1 id="atlas-title">Cardinal manifestations <em>&amp; presentation of diseases</em></h1>
        <p class="feature-intro">Start with what the patient presents. Study the mechanisms, compare the clues, and work through a case.</p>
        <div class="actions">
          <a class="button button-gold" href="#chapter-index" data-jump="chapter-index">${icon('grid')} Browse chapters</a>
          <a class="button button-hero" id="resume-link" href="#index" hidden>${icon('clock')}<span>Resume study</span></a>
        </div>
        <div class="feature-meta"><span><strong>${chapters.length}</strong> chapters</span><span><strong>${sections.length}</strong> sections</span><span><strong>${chapters.length}</strong> cases</span></div>
      </div>
      <a class="plate" href="${chapterUrl(14)}" aria-label="Study how pain begins in Chapter 14">
        <div class="plate-card">
          <div class="plate-top"><span>Pain mechanisms</span>${icon('expand')}</div>
          <div class="plate-image"><img src="assets/nociceptor.webp" width="900" height="803" alt="Diagram of peripheral nociceptor activation beneath the skin, showing inflammatory mediators"></div>
          <div class="plate-caption"><span>FIGURE 14-2A</span><strong>Primary nociceptor activation</strong></div>
        </div>
      </a>
    </section>`;
  }

  function sectionNav(active) {
    return `<aside class="section-side" aria-label="Chapter sections">
      <h2>Browse by section</h2>
      <nav class="section-nav" aria-label="Filter chapters by section">
        <a href="#index" ${!active ? 'aria-current="page"' : ''}>${icon('grid')}<span>All chapters</span><small>${chapters.length}</small></a>
        ${sections.map(section => {
          const total = chapters.filter(chapter => chapter.section === section.id).length;
          return `<a href="${sectionUrl(section.id)}" ${accent(section)} ${active === section.id ? 'aria-current="page"' : ''}>${icon(section.icon)}<span>${escape(section.short)}</span><small>${total}</small></a>`;
        }).join('')}
      </nav>
      <div class="progress-panel">
        <div><strong>Study progress</strong><span id="progress-text"></span></div>
        <progress id="progress-meter" max="${chapters.length}" value="0" aria-label="Chapters studied"></progress>
      </div>
    </aside>`;
  }

  function chapterCard(chapter) {
    const section = bySection.get(chapter.section);
    return `<article class="chapter-card" ${accent(section)}>
      <div class="card-top"><span class="chapter-id">CHAPTER ${chapter.number}</span>${saveButton(chapter)}</div>
      <h3><a href="${chapterUrl(chapter.number)}">${escape(chapter.title)}</a></h3>
      <p>${escape(chapter.summary)}</p>
      <div class="card-bottom"><span>${itemCount(chapter.topics.length, 'topic')} <span aria-hidden="true">·</span> ${itemCount(chapter.figures.length, 'figure')}</span>
      <span data-study-indicator="${chapter.number}">${studyIndicator(chapter.number)}</span></div>
    </article>`;
  }

  function studyIndicator(number) {
    return state.completed.includes(number) ? `<span class="studied">${icon('check')} Studied</span>` :
      `<span class="card-indicator" aria-hidden="true">${icon('book')}</span>`;
  }

  function chapterGrid(items) {
    return `<div class="chapter-grid">${items.map(chapterCard).join('')}</div>`;
  }

  function setResults() {
    const target = document.getElementById('chapter-results');
    const matches = find(chapters, query, current.section);
    const selected = bySection.get(current.section);
    document.getElementById('result-count').textContent = itemCount(matches.length, 'chapter');
    document.getElementById('clear-search').hidden = !query;
    if (!matches.length) {
      target.innerHTML = `<div class="empty"><h3>No matching chapters</h3><p>Try a symptom, a chapter number, or a broader term.</p>${selected ? `<a class="text-link" href="#index">Search all chapters</a>` : ''}</div>`;
    } else if (query.trim() || selected) {
      target.innerHTML = chapterGrid(matches);
    } else {
      target.innerHTML = sections.map(section => `<section class="section-group" aria-label="${escape(section.title)}" ${accent(section)}>
        <div class="group-heading"><h3>${icon(section.icon)}${escape(section.title)}</h3><a class="text-link" href="${sectionUrl(section.id)}">View section</a></div>
        ${chapterGrid(matches.filter(chapter => chapter.section === section.id))}
      </section>`).join('');
    }
  }

  function indexView() {
    const section = bySection.get(current.section);
    return `<div class="shell index-page">${hero()}
      <form class="search-bar" role="search">
        ${icon('search')}
        <label class="screen-reader" for="chapter-search">Search chapters, topics and figures</label>
        <input id="chapter-search" type="search" autocomplete="off" placeholder="Search chapters, symptoms, or findings…" value="${escape(query)}">
        <button type="button" id="clear-search" class="icon-button" data-action="clear-search" aria-label="Clear search" hidden>${icon('close')}</button>
      </form>
      <div class="directory">
        ${sectionNav(current.section)}
        <section class="directory-main" id="chapter-index" tabindex="-1">
          <div class="directory-heading"><h2>${escape(section?.short ?? 'Chapter index')}</h2><span id="result-count" role="status"></span></div>
          <div id="chapter-results"></div>
        </section>
      </div>
    </div>`;
  }

  function savedView() {
    const saved = state.saved.map(number => byNumber.get(number));
    return `<section class="shell saved-page">
      <p class="chapter-id">YOUR LIBRARY</p>
      <div class="directory-heading"><h1 tabindex="-1" id="saved-heading">Saved chapters</h1><span>${itemCount(saved.length, 'chapter')}</span></div>
      ${saved.length ? chapterGrid(saved) : `<div class="empty">${icon('bookmark')}<h2>Build your reading list</h2><p>Use the bookmark on any chapter to save it here.</p><a class="button button-solid" href="#index">Browse chapters</a></div>`}
    </section>`;
  }

  function topicTitle(topic, index) {
    return `<h3 id="topic-${index}" tabindex="-1">${escape(topic.title)}</h3>`;
  }

  function comparisonView(comparison) {
    if (!comparison) return '';
    const [, first, second] = comparison.columns;
    return `<section class="concept-comparison" aria-labelledby="comparison-title">
      <h2 id="comparison-title" tabindex="-1">${escape(comparison.title)}</h2>
      <div class="comparison-grid">${comparison.rows.map(([label, a, b]) => `<article>
        <h3>${escape(label)}</h3>
        <dl><div><dt>${escape(first)}</dt><dd>${escape(a)}</dd></div><div><dt>${escape(second)}</dt><dd>${escape(b)}</dd></div></dl>
      </article>`).join('')}</div>
    </section>`;
  }

  function recallView(items) {
    if (!items?.length) return '';
    return `<section class="recall-section" aria-labelledby="recall-title">
      <h2 id="recall-title" tabindex="-1">Explain it back</h2>
      <p>Answer in your own words, then reveal the reasoning.</p>
      ${items.map(item => `<details class="recall-prompt">
        <summary>${escape(item.prompt)}</summary><p>${escape(item.answer)}</p>
      </details>`).join('')}
    </section>`;
  }

  function painSequencePanel(step) {
    return `<strong>${step.title}</strong><p>${step.text}</p>`;
  }

  function painSequenceView() {
    return `<section class="pain-sequence" aria-labelledby="pain-sequence-title">
      <h4 id="pain-sequence-title">Trace the two sensations</h4>
      <div class="sequence-controls" role="group" aria-label="Stages of pain after touching a hot pan">
        ${painSequence.map((step, index) => `<button class="button button-outline" type="button" data-action="pain-sequence" data-step="${step.key}" aria-pressed="${index === 0}">${step.label}</button>`).join('')}
      </div>
      <div id="pain-sequence-panel" class="sequence-panel" data-step="first" aria-live="polite">${painSequencePanel(painSequence[0])}</div>
    </section>
    <figure class="lesson-figure">
      <img src="assets/nociceptor.webp" alt="Pressure and chemical mediators act on a nociceptor ending in the skin" width="900" height="803" loading="lazy">
      <figcaption><strong>How an injured area becomes tender</strong><p>The arrows point to the sensory ending. A damaging stimulus or bradykinin (BK) can activate it. Prostaglandins (PG) make it more responsive, helping explain why a touch that was comfortable before the injury now hurts.</p></figcaption>
    </figure>`;
  }

  function lessonView(chapter) {
    const topicList = `<ol>${chapter.topics.map((topic, index) => `<li><button type="button" data-jump="topic-${index}">${escape(topic.title)}</button></li>`).join('')}</ol>
      <div class="toc-practice">${chapter.comparison ? '<button type="button" data-jump="comparison-title">Compare concepts</button>' : ''}
      ${chapter.recall?.length ? '<button type="button" data-jump="recall-title">Explain it back</button>' : ''}</div>`;
    return `<section class="reader-layout" aria-label="Chapter lesson">
      <div class="lesson-contents">
        <header class="section-intro"><h2>Core concepts</h2></header>
        <details class="reader-toc reader-toc-mobile"><summary>In this lesson</summary>${topicList}</details>
        ${chapter.topics.map((topic, index) => `<article class="topic">
          <div class="topic-numeral" aria-hidden="true">${String(index + 1).padStart(2, '0')}</div>
          <div>${topicTitle(topic, index)}
          <div class="topic-text">${topic.text.split(/\n\s*\n/).map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}</div>
          ${topic.example ? `<aside class="worked-example" aria-label="Worked example"><strong>Worked example</strong><p>${escape(topic.example)}</p></aside>` : ''}
          ${chapter.number === 14 && index === 0 && topic.example ? painSequenceView() : ''}
          </div>
        </article>`).join('')}
        ${comparisonView(chapter.comparison)}
        ${recallView(chapter.recall)}
        <div class="lesson-next"><div><h3>Apply the concepts</h3><p>Work through a short clinical scenario.</p></div><a class="button button-solid" href="${chapterUrl(chapter.number, 'case')}">${icon('case')} Open case</a></div>
      </div>
      <aside aria-label="Chapter contents" class="reader-aside">
        <div class="reader-toc"><h2>In this lesson</h2>
          ${topicList}
        </div>
      </aside>
    </section>`;
  }

  function caseView(chapter) {
    const studyCase = chapter.case;
    const selection = answers.get(chapter.number);
    return `<section class="case-layout">
      <div class="case-definition">
        <div class="case-badge">${icon('case')} CLINICAL REASONING</div>
        <h2>Work through the case</h2>
        <p class="case-prompt" id="case-prompt">${escape(studyCase.prompt)}</p>
        <form id="case-form">
          <fieldset aria-describedby="case-prompt" ${selection !== undefined ? 'disabled' : ''}>
            <legend>Choose the best answer</legend>
            ${studyCase.choices.map((choice, index) => `<label class="case-option ${selection !== undefined && index === studyCase.answer ? 'right' : ''} ${selection === index && index !== studyCase.answer ? 'wrong' : ''}">
              <input type="radio" name="choice" value="${index}" required ${selection === index ? 'checked' : ''}>
              <span>${escape(choice)}</span>
              ${selection !== undefined && index === studyCase.answer ? '<span class="answer-note">Correct answer</span>' : ''}
              ${selection === index && index !== studyCase.answer ? '<span class="answer-note">Your answer</span>' : ''}
            </label>`).join('')}
          </fieldset>
          ${selection === undefined ? `<button class="button button-solid" type="submit">${icon('check')} Check answer</button>` : ''}
        </form>
        ${selection !== undefined ? `<div id="case-feedback" class="case-feedback" tabindex="-1">
          <h3>${selection === studyCase.answer ? 'Correct' : 'Review the reasoning'}</h3><p>${escape(studyCase.explanation)}</p>
          <div class="actions"><button class="button button-outline" type="button" data-action="reset-case">Try again</button></div>
        </div>` : ''}
      </div>
      <aside class="reader-reference case-aside"><h2>Review the reasoning</h2><a class="text-link" href="${chapterUrl(chapter.number)}">Back to the lesson</a></aside>
    </section>`;
  }

  function figureEntries(chapter) {
    const entries = [];
    const pages = new Map();
    for (const figure of chapter.figures) {
      if (figure.focused) {
        entries.push([figure]);
        continue;
      }
      if (!pages.has(figure.page)) {
        const group = [];
        pages.set(figure.page, group);
        entries.push(group);
      }
      pages.get(figure.page).push(figure);
    }
    return entries;
  }

  function captionStart(description) {
    const firstSentence = description.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
    return firstSentence.length > 120 ? `${firstSentence.slice(0, 116).trimEnd()}…` : firstSentence;
  }

  function visualCard(figures, index) {
    const first = figures[0];
    const last = figures.at(-1);
    const label = first === last ? first.label : `${first.label} to ${last.label}`;
    return `<article class="visual-card">
      <button class="visual-open" type="button" data-action="open-figure" data-index="${index}" aria-label="Inspect ${escape(label)}">
        <div class="visual-preview ${first.focused ? 'focused-figure' : ''}"><img src="${first.preview}" alt="" loading="lazy" decoding="async"><span class="figure-expand">${icon('expand')}</span></div>
        <div class="visual-info"><strong>${escape(label)}</strong>${first.focused ? '' : `<span>Source page ${first.page}</span>`}</div>
      </button>
      <div class="visual-description">${figures.slice(0, 2).map(item => `<p>${escape(captionStart(item.description))}</p>`).join('')}
        ${figures.length > 2 ? `<p class="more-captions">+ ${itemCount(figures.length - 2, 'figure')} on this page</p>` : ''}</div>
    </article>`;
  }

  function figuresView(chapter) {
    const groups = figureEntries(chapter);
    return `<section class="visual-library">
      ${groups.length ? `<header class="section-intro"><h2>Chapter figures</h2><p>Select a figure to zoom in and see what it illustrates.</p></header>
      <div class="visual-grid">${groups.map(visualCard).join('')}</div>` : ''}
      ${comparisonView(chapter.comparison)}
    </section>`;
  }

  function sourceView(chapter) {
    return `<section class="source-layout">
      <div class="source-definition">
        <div class="case-badge">${icon('file')} OPTIONAL READING</div>
        <h2>Original textbook chapter</h2>
        <p>Harrison’s Principles of Internal Medicine, 22nd edition. Find the pages that support a lesson topic or open the full chapter.</p>
        <div class="actions">${sourceLink(chapter, 1, 'Open chapter PDF', 'button button-solid')}<a class="button button-outline" href="${chapter.source}" download>${icon('download')} Download PDF</a></div>
        <div class="table-library"><h3>Textbook references by topic</h3><ul>${chapter.topics.map(topic => `<li><span>${escape(topic.title)}</span>
          ${sourceLink(chapter, topic.page, `PDF ${topic.endPage && topic.endPage > topic.page ? 'pp.' : 'p.'} ${range(topic.page, topic.endPage)}`)}</li>`).join('')}
          <li><span>Clinical reasoning case</span>${sourceLink(chapter, chapter.case.page)}</li></ul></div>
        ${chapter.tables.length ? `<section class="table-library"><h3>Textbook tables</h3><ul>${chapter.tables.map(table =>
          `<li>${sourceLink(chapter, table.page, table.label)}<span>${escape(table.description)}</span></li>`).join('')}</ul></section>` : ''}
      </div>
      <aside class="reader-reference case-aside"><h2>Page references</h2><p>Study links use the PDF page number. Chapters can share their first or last page with a neighbouring chapter.</p></aside>
    </section>`;
  }

  function chapterView(chapter) {
    const section = bySection.get(chapter.section);
    const done = state.completed.includes(chapter.number);
    const tabs = { lesson: 'Lesson', case: 'Case', figures: 'Visuals', source: 'Textbook' };
    const views = { lesson: lessonView, case: caseView, figures: figuresView, source: sourceView };
    const previous = byNumber.get(chapter.number - 1);
    const next = byNumber.get(chapter.number + 1);
    const visual = ['skin', 'hematology', 'senses'].includes(section.id) && chapter.figures[0];
    return `<div class="shell chapter-page" ${accent(section)}>
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="#index">Chapter index</a>${icon('chevron')}<a href="${sectionUrl(section.id)}">${escape(section.short)}</a>${icon('chevron')}<span>Chapter ${chapter.number}</span></nav>
      <header class="chapter-hero ${visual ? 'has-figure' : ''}">
        <div class="chapter-hero-copy">
          <p class="kicker">${icon(section.icon)} CHAPTER ${chapter.number} <span class="kicker-separator"></span> ${escape(section.short)}</p>
          <h1>${escape(chapter.title)}</h1>
          <p class="chapter-summary">${escape(chapter.summary)}</p>
          <div class="actions">${saveButton(chapter, true)}
            <button class="button button-hero" data-action="complete" data-chapter="${chapter.number}" type="button" aria-pressed="${done}" aria-label="Mark chapter as studied">${icon('check')}<span>${done ? 'Studied' : 'Mark as studied'}</span></button>
          </div>
        </div>
        ${visual ? `<a class="chapter-figure" href="${chapterUrl(chapter.number, 'figures')}"><img src="${visual.preview}" width="395" height="506" alt=""><span>${icon('image')} Explore chapter figures</span></a>` :
          `<div class="chapter-watermark" aria-hidden="true">${icon(section.icon)}</div>`}
      </header>
      <nav class="chapter-tabs" aria-label="Chapter study modes">
        ${Object.entries(tabs).map(([tab, label]) => `<a href="${chapterUrl(chapter.number, tab)}" ${tab === 'source' ? 'class="optional-tab"' : ''} ${current.tab === tab ? 'aria-current="page"' : ''}>${escape(label)}</a>`).join('')}
      </nav>
      ${views[current.tab](chapter)}
      <nav class="chapter-pagination" aria-label="Previous and next chapter">
        ${previous ? `<a href="${chapterUrl(previous.number)}"><span>Previous · Chapter ${previous.number}</span><strong>${escape(previous.title)}</strong></a>` : '<span></span>'}
        ${next ? `<a href="${chapterUrl(next.number)}"><span>Next · Chapter ${next.number}</span><strong>${escape(next.title)}</strong></a>` : '<span></span>'}
      </nav>
    </div>`;
  }

  function render({ focus = false, preserveScroll = false } = {}) {
    const previous = current;
    current = route(location.hash);
    const chapter = byNumber.get(current.chapter);
    if (dialog.open) dialog.close();
    if (chapter) {
      state.last = chapter.number;
      saveState();
    }
    main.innerHTML = chapter ? chapterView(chapter) : current.view === 'saved' ? savedView() : indexView();
    document.title = chapter ? `${chapter.title} · Harrison’s Study Atlas` : current.view === 'saved' ?
      'Saved chapters · Harrison’s Study Atlas' : 'Part II · Harrison’s Study Atlas';
    if (current.view === 'index') setResults();
    updateNavigation();
    const selectedMode = previous?.chapter && previous.chapter === current.chapter && previous.tab !== current.tab ?
      document.querySelector('.chapter-tabs [aria-current="page"]') : null;
    if (focus) (selectedMode || main).focus({ preventScroll: true });
    if (preserveScroll) return;

    if (current.view === 'index' && (current.section || previous?.view === 'index' && previous.section)) {
      showIndexResults(focus);
    } else if (selectedMode) {
      document.querySelector('.chapter-tabs').scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }

  function showIndexResults(focus = true) {
    const results = document.getElementById('chapter-index');
    if (focus) results.focus({ preventScroll: true });
    results.scrollIntoView({ block: 'start' });
  }

  function showFigure(index, direction) {
    const chapter = byNumber.get(current.chapter);
    const groups = figureEntries(chapter);
    const items = groups[index];
    if (!items) return;
    figureIndex = index;
    const first = items[0];
    dialog.innerHTML = `<div class="dialog-head">
      <div><h2 id="figure-dialog-title">${escape(first.label)}${items.length > 1 ? ` to ${escape(items.at(-1).label)}` : ''}</h2><p>Image ${index + 1} of ${groups.length}</p></div>
      <button class="icon-button" type="button" data-action="close-figure" aria-label="Close figure viewer" autofocus>${icon('close')}</button>
    </div>
    <div class="dialog-toolbar">
      <button class="button button-outline" type="button" data-action="previous-figure" ${index === 0 ? 'disabled' : ''}>Previous image</button>
      <button class="button button-outline" data-action="zoom-figure" type="button" aria-pressed="false">${icon('expand')}<span>Zoom in</span></button>
      <button class="button button-outline" type="button" data-action="next-figure" ${index === groups.length - 1 ? 'disabled' : ''}>Next image</button>
    </div>
    <div class="figure-scroller" tabindex="0" aria-label="Scrollable figure"><img src="${first.image}" alt="${escape(first.focused ? captionStart(first.description) : `Textbook page containing ${items.map(item => item.label).join(', ')}`)}"></div>
    <div class="caption-list">${items.map(item => `<p><strong>${escape(item.label)}</strong> ${escape(item.description)}</p>`).join('')}</div>
    <div class="dialog-source">${sourceLink(chapter, first.page, 'Open textbook page')}</div>`;
    if (!dialog.open) dialog.showModal();
    else {
      dialog.scrollTop = 0;
      const preferred = dialog.querySelector(`[data-action="${direction}"]:not(:disabled)`);
      const fallback = dialog.querySelector('.dialog-toolbar button:not(:disabled)');
      (preferred ?? fallback).focus({ preventScroll: true });
    }
  }

  function toggleChapter(button, field) {
    const number = Number(button.dataset.chapter);
    const active = !state[field].includes(number);
    state[field] = active ? [...state[field], number] : state[field].filter(value => value !== number);
    saveState();
    if (field === 'saved' && current.view === 'saved') {
      render({ preserveScroll: true });
      const next = main.querySelector('[data-action="save"]') ?? document.getElementById('saved-heading');
      next.focus();
    } else {
      syncStudyControls();
    }
    announce(`${byNumber.get(number).title} ${field === 'saved' ? (active ? 'saved.' : 'removed from saved chapters.') : (active ? 'marked as studied.' : 'marked as unread.')}`);
  }

  function syncStudyControls() {
    updateNavigation();
    for (const button of main.querySelectorAll('[data-action="save"], [data-action="complete"]')) {
      const saved = button.dataset.action === 'save';
      const active = state[saved ? 'saved' : 'completed'].includes(Number(button.dataset.chapter));
      button.setAttribute('aria-pressed', String(active));
      if (saved) button.title = active ? 'Remove from saved chapters' : 'Save chapter';
      const label = button.querySelector('span');
      if (label) label.textContent = saved ? (active ? 'Saved' : 'Save chapter') : (active ? 'Studied' : 'Mark as studied');
    }
    for (const indicator of main.querySelectorAll('[data-study-indicator]')) {
      indicator.innerHTML = studyIndicator(Number(indicator.dataset.studyIndicator));
    }
  }

  document.addEventListener('click', event => {
    const jump = event.target.closest('[data-jump], .skip');
    if (jump) {
      event.preventDefault();
      const target = document.getElementById(jump.dataset.jump || 'main-content');
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
      return;
    }

    const button = event.target.closest('[data-action]');
    if (!button) return;
    switch (button.dataset.action) {
      case 'save':
        toggleChapter(button, 'saved');
        break;
      case 'complete':
        toggleChapter(button, 'completed');
        break;
      case 'clear-search':
        query = '';
        document.getElementById('chapter-search').value = '';
        setResults();
        document.getElementById('chapter-search').focus();
        break;
      case 'reset-case':
        answers.delete(current.chapter);
        render({ preserveScroll: true });
        document.querySelector('#case-form input').focus();
        break;
      case 'open-figure':
        lastFigureTrigger = button;
        showFigure(Number(button.dataset.index));
        break;
      case 'close-figure':
        dialog.close();
        break;
      case 'next-figure':
        showFigure(figureIndex + 1, 'next-figure');
        break;
      case 'previous-figure':
        showFigure(figureIndex - 1, 'previous-figure');
        break;
      case 'zoom-figure': {
        const zoomed = dialog.querySelector('.figure-scroller').classList.toggle('zoomed');
        button.setAttribute('aria-pressed', String(zoomed));
        button.querySelector('span').textContent = zoomed ? 'Zoom out' : 'Zoom in';
        break;
      }
      case 'pain-sequence': {
        const step = painSequence.find(item => item.key === button.dataset.step);
        const panel = document.getElementById('pain-sequence-panel');
        for (const option of main.querySelectorAll('[data-action="pain-sequence"]')) {
          option.setAttribute('aria-pressed', String(option === button));
        }
        panel.dataset.step = step.key;
        panel.innerHTML = painSequencePanel(step);
        break;
      }
    }
  });

  document.addEventListener('input', event => {
    if (event.target.id !== 'chapter-search') return;
    query = event.target.value;
    setResults();
  });

  document.addEventListener('submit', event => {
    if (event.target.matches('.search-bar')) {
      event.preventDefault();
      showIndexResults();
      return;
    }
    if (event.target.id !== 'case-form') return;
    event.preventDefault();
    const choice = new FormData(event.target).get('choice');
    if (choice === null) return;
    answers.set(current.chapter, Number(choice));
    render({ preserveScroll: true });
    document.getElementById('case-feedback').focus();
  });

  dialog.addEventListener('close', () => {
    lastFigureTrigger?.focus({ preventScroll: true });
  });

  window.addEventListener('hashchange', () => render({ focus: true }));
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    const previousSaved = state.saved.join(',');
    state = progress(event.newValue);
    if (current.view === 'saved' && previousSaved !== state.saved.join(',')) {
      const focused = document.activeElement;
      render({ preserveScroll: true });
      if (focused.dataset.chapter) {
        (main.querySelector(`[data-chapter="${focused.dataset.chapter}"]`) ??
          document.getElementById('saved-heading')).focus({ preventScroll: true });
      }
    } else {
      syncStudyControls();
    }
  });

  render();
})();
