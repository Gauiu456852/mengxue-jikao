/* ============================================================
   孟學輯考 · 介面與本地 AI 對讀引擎
   ============================================================ */
(function () {
  'use strict';

  const M = window.MENG;
  const DIMS = M.dimensions;
  const DIM_BY_KEY = Object.fromEntries(DIMS.map(d => [d.key, d]));
  const ERAS = M.eras;
  const ERA_BY_ID = Object.fromEntries(ERAS.map(e => [e.id, e]));
  const ERA_ORDER = ERAS.map(e => e.id);
  const VOLUME_BY_ID = Object.fromEntries(M.volumes.map(v => [v.id, v]));
  const CHAPTER_BY_ID = Object.fromEntries(M.chapters.map(c => [c.id, c]));
  const PART_ORDER = { '上': 0, '下': 1 };
  const USER_ENTRY_KEY = 'mx-user-entries-v1';
const AI_CONFIG_KEY = 'mx-ai-api-v1';
const DEFAULT_AI_CONFIG = { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '', enabled: true };
function readAiConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_CONFIG_KEY) || '{}');
    return {
      baseUrl: String(raw.baseUrl || DEFAULT_AI_CONFIG.baseUrl),
      model: String(raw.model || DEFAULT_AI_CONFIG.model),
      apiKey: String(raw.apiKey || ''),
      enabled: raw.enabled !== false
    };
  } catch (e) {
    return { ...DEFAULT_AI_CONFIG };
  }
}
function writeAiConfig(config) {
  try { localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(config)); } catch (e) { /* 隱私模式下可能無法儲存 */ }
}
  const USER_ENTRY_MAP = new Map();
  readUserEntries().forEach(raw => {
    const ch = CHAPTER_BY_ID[raw.chapterId];
    if (!ch || !raw.quote) return;
    const entry = normalizeUserEntry(raw, ch);
    ch.entries.push(entry);
    USER_ENTRY_MAP.set(entry.id, entry);
  });
  const ALL_ENTRIES = new Map();
  M.chapters.forEach(c => c.entries.forEach(e => ALL_ENTRIES.set(e.id, { ...e, chapter: c })));
  const VOLUME_ORDER = Object.fromEntries(M.volumes.map((v, i) => [v.id, i]));
  const LIBRARY_ENTRIES = [...ALL_ENTRIES.values()].sort((a, b) => {
    const va = VOLUME_ORDER[a.chapter.volume] ?? 99;
    const vb = VOLUME_ORDER[b.chapter.volume] ?? 99;
    if (va !== vb) return va - vb;
    if (a.chapter.part !== b.chapter.part) return (PART_ORDER[a.chapter.part] ?? 9) - (PART_ORDER[b.chapter.part] ?? 9);
    if (a.chapter.number !== b.chapter.number) return a.chapter.number - b.chapter.number;
    const ea = ERA_ORDER.indexOf(a.era);
    const eb = ERA_ORDER.indexOf(b.era);
    if (ea !== eb) return ea - eb;
    return a.author.localeCompare(b.author, 'zh-Hant');
  });
  const AUTHOR_STATS = new Map();
  LIBRARY_ENTRIES.forEach(entry => {
    if (!AUTHOR_STATS.has(entry.author)) {
      AUTHOR_STATS.set(entry.author, { count: 0, books: new Set(), eras: new Set() });
    }
    const stat = AUTHOR_STATS.get(entry.author);
    stat.count += 1;
    stat.books.add(entry.chapter.volume);
    stat.eras.add(entry.era);
  });
  const CHAPTERS_BY_VOLUME = Object.fromEntries(M.volumes.map(v => [
    v.id,
    M.chapters
      .filter(c => c.volume === v.id)
      .sort((a, b) => (PART_ORDER[a.part] ?? 9) - (PART_ORDER[b.part] ?? 9) || a.number - b.number)
  ]));
  const CHAPTER_INDEX = Object.fromEntries(M.chapters.map((c, i) => [c.id, i]));

  const ERA_METHOD = {
    preqin: '諸子對讀',
    han: '章句與批判',
    weijin: '道統與心性',
    songyuanming: '理學與心學',
    qing: '考據與氣論',
    modern: '還原與重構'
  };

  const FOCUS_LABEL = {
    general: '綜合',
    metaphysics: '義理',
    politics: '政治',
    philology: '方法',
    mind: '心性'
  };

  const DIM_COMMENT = {
    philology: '一者把解释建立在字词、声韵或版本的证据上，另一者让义理与整体结构先行；这决定了他们如何判定“文本原意”。',
    metaphysics: '一者追问天理、性体或天道等超越根据，另一者更愿把问题收束到人伦日用的实践判断。',
    politics: '一者把章句读成治国、制度与权力合法性问题，另一者则将其内化为心性修养或人格命题。',
    mind: '一者重视工夫体证与心体呈现，另一者更重文本、历史与制度的脉络。',
    critique: '一者对权威注疏或时代秩序保持质疑，另一者以传承、阐释与体系建构为主。',
    modern: '一者以现代学术语言重述经典，另一者仍沿用古典注疏的论述方式与问题框架。'
  };

  const RADAR_COLORS = ['#8a5a3c', '#9d3b2f', '#3f6b5a', '#42627a', '#a17c34', '#8a4b57', '#5b5570', '#3f6669'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function readStoredLang() {
    try {
      return localStorage.getItem('mx-lang');
    } catch (e) {
      return null;
    }
  }

  function writeStoredLang(lang) {
    try {
      localStorage.setItem('mx-lang', lang);
    } catch (e) {
      /* file:// 或隱私模式可能停用儲存，忽略即可 */
    }
  }

  function readStoredSound() {
    try {
      return localStorage.getItem('mx-sound') !== 'off';
    } catch (e) {
      return true;
    }
  }

  function writeStoredSound(on) {
    try {
      localStorage.setItem('mx-sound', on ? 'on' : 'off');
    } catch (e) {
      /* ignore */
    }
  }

  function readUserEntries() {
    try {
      const raw = JSON.parse(localStorage.getItem(USER_ENTRY_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return [];
    }
  }

  function writeUserEntries(list) {
    try {
      localStorage.setItem(USER_ENTRY_KEY, JSON.stringify(list));
    } catch (e) {
      /* 隱私模式下可能無法儲存 */
    }
  }

  function normalizeUserEntry(raw, chapter) {
    const era = ERA_BY_ID[raw.era] ? raw.era : ERA_ORDER[0];
    const lens = { philology: 50, metaphysics: 50, politics: 50, mind: 50, critique: 50, modern: 50 };
    return {
      id: raw.id || `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      chapterId: chapter.id,
      era,
      author: String(raw.author || '').trim(),
      work: String(raw.work || '').trim() || '使用者自注',
      school: String(raw.school || '').trim() || '本地自注',
      stance: String(raw.stance || '').trim() || '我的解讀',
      quote: String(raw.quote || '').trim(),
      trans: String(raw.trans || '').trim(),
      summary: String(raw.summary || '').trim() || '使用者自注，尚未填寫摘要。',
      method: String(raw.method || '').trim() || '使用者自注',
      keywords: Array.isArray(raw.keywords)
        ? raw.keywords.map(k => String(k).trim()).filter(Boolean).slice(0, 8)
        : String(raw.keywords || '').split(/[，,、;；\s]+/).map(k => k.trim()).filter(Boolean).slice(0, 8),
      lens: raw.lens && typeof raw.lens === 'object' ? raw.lens : lens,
      isUser: true,
      createdAt: raw.createdAt || Date.now()
    };
  }

  function persistUserEntries() {
    const list = [...USER_ENTRY_MAP.values()].map(entry => ({
      id: entry.id,
      chapterId: entry.chapterId,
      era: entry.era,
      author: entry.author,
      work: entry.work,
      school: entry.school,
      stance: entry.stance,
      quote: entry.quote,
      trans: entry.trans,
      summary: entry.summary,
      method: entry.method,
      keywords: entry.keywords,
      lens: entry.lens,
      createdAt: entry.createdAt
    }));
    writeUserEntries(list);
  }

  const state = {
    view: 'cover',
    volumeId: null,
    chapterId: null,
    eraId: null,
    selected: [],
    focus: 'general',
    aiOpen: false,
    aiEntries: [],
    lastReport: null,
    aiTimer: null,
    lang: (readStoredLang() === 'simp' ? 'simp' : 'trad'),
    sound: readStoredSound(),
    libraryEra: 'all',
    libraryVolume: 'all',
    libraryAuthor: 'all',
    libraryQuery: '',
    libraryLimit: 24,
    passageQuery: '',
    passageLimit: 60,
    entrySearchLimit: 30,
    semanticOn: true,
    aiConfig: readAiConfig(),
    aiExpansion: null,
    aiLoading: false,
    aiError: '',
    aiSeq: 0,
    aiTimer: null,
    aiAbort: null,
    pendingEra: null,
    userEditingId: null
  };

  let toastTimer = null;
  let lastFocused = null;
  let toSimp = null;
  let toTrad = null;
  let langObserver = null;
  let audioCtx = null;

  if (window.OpenCC) {
    try {
      toSimp = window.OpenCC.Converter({ from: 't', to: 'cn' });
      toTrad = window.OpenCC.Converter({ from: 'cn', to: 't' });
    } catch (e) {
      toSimp = null;
      toTrad = null;
    }
  }

  /* ------------------------------------------------------------
     小工具
     ------------------------------------------------------------ */

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ESC_MAP[ch]);
  }

  function eraName(id) {
    return (ERA_BY_ID[id] || {}).name || id;
  }

  function chapterOf(id) {
    return CHAPTER_BY_ID[id] || null;
  }

  function volumeOfChapter(ch) {
    return VOLUME_BY_ID[ch.volume] || null;
  }

  function eraEntries(ch, eraId) {
    return ch.entries.filter(e => e.era === eraId);
  }

  function firstSentence(text) {
    const m = String(text || '').match(/^.*?[。；]/);
    return m ? m[0] : String(text || '');
  }

  function shorten(text, limit) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    return s.length > limit ? s.slice(0, limit) + '…' : s;
  }

  function stripPeriod(text) {
    return String(text || '').replace(/[。；;]\s*$/, '');
  }

  function fmtInt(n) {
    return Math.round(Number(n) || 0);
  }

  function chineseNum(n) {
    const chars = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四'];
    return chars[n] || String(n + 1);
  }

  /* ------------------------------------------------------------
     繁體／簡體
     ------------------------------------------------------------ */

  const LANG_SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA']);
  const LANG_ATTRS = ['aria-label', 'title', 'alt', 'placeholder', 'data-search'];

  function converterFor(lang) {
    return lang === 'simp' ? toSimp : toTrad;
  }

  function convertTextNode(node, converter) {
    if (!node || node.nodeType !== 3 || !converter) return;
    const value = node.nodeValue;
    if (!value || !value.trim()) return;
    const next = converter(value);
    if (next !== value) node.nodeValue = next;
  }

  function convertAttrs(el, converter) {
    if (!el || el.nodeType !== 1 || !converter) return;
    for (const attr of LANG_ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const value = el.getAttribute(attr);
      if (!value || !value.trim()) continue;
      const next = converter(value);
      if (next !== value) el.setAttribute(attr, next);
    }
  }

  function convertSubtree(root, converter) {
    if (!root || !converter) return;
    if (root.nodeType === 3) {
      convertTextNode(root, converter);
      return;
    }
    if (root.nodeType !== 1 || LANG_SKIP.has(root.tagName)) return;
    convertAttrs(root, converter);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || parent.closest('script, style, noscript, textarea')) return NodeFilter.FILTER_REJECT;
        return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => convertTextNode(node, converter));
    root.querySelectorAll('[aria-label], [title], [alt], [placeholder], [data-search]').forEach(el => convertAttrs(el, converter));
  }

  function convertHead(converter) {
    if (!converter) return;
    document.title = converter(document.title);
    $$('meta[name="description"], meta[property="og:title"], meta[property="og:description"]').forEach(el => {
      const value = el.getAttribute('content');
      if (value) el.setAttribute('content', converter(value));
    });
  }

  function disconnectLangObserver() {
    if (langObserver) {
      langObserver.disconnect();
      langObserver = null;
    }
  }

  function startLangObserver() {
    if (langObserver || !document.body) return;
    langObserver = new MutationObserver(mutations => {
      const converter = converterFor(state.lang);
      if (!converter) return;
      langObserver.disconnect();
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach(node => convertSubtree(node, converter));
        } else if (mutation.type === 'characterData') {
          convertTextNode(mutation.target, converter);
        } else if (mutation.type === 'attributes') {
          convertAttrs(mutation.target, converter);
        }
      }
      langObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: LANG_ATTRS
      });
    });
    langObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: LANG_ATTRS
    });
  }

  function updateLangToggle() {
    const btn = $('#langToggle');
    if (!btn) return;
    const isSimp = state.lang === 'simp';
    btn.setAttribute('aria-pressed', String(isSimp));
    btn.setAttribute('aria-label', isSimp ? '切換為繁體字' : '切換為簡體字');
  }

  function setLanguage(lang) {
    playPaperSound('tick');
    state.lang = lang === 'simp' ? 'simp' : 'trad';
    writeStoredLang(state.lang);
    document.documentElement.lang = state.lang === 'simp' ? 'zh-Hans' : 'zh-Hant';
    const converter = converterFor(state.lang);
    if (converter) {
      disconnectLangObserver();
      convertSubtree(document.body, converter);
      convertHead(converter);
      startLangObserver();
    }
    updateLangToggle();
    updateSoundToggle();
    const search = $('#chapterSearch');
    if (search && search.value) {
      search.value = '';
      filterChapters();
    }
    if (state.libraryQuery) {
      state.libraryQuery = '';
      if ($('#librarySearch')) $('#librarySearch').value = '';
    }
    if (state.passageQuery) {
      state.passageQuery = '';
      if ($('#passageSearchInput')) $('#passageSearchInput').value = '';
      clearAiState();
      if (state.view === 'passages') renderPassageSearch();
    }
  }

  function applyInitialLanguage() {
    document.documentElement.lang = state.lang === 'simp' ? 'zh-Hans' : 'zh-Hant';
    updateLangToggle();
    updateSoundToggle();
    const converter = converterFor(state.lang);
    if (converter) {
      convertSubtree(document.body, converter);
      convertHead(converter);
    }
    startLangObserver();
    document.documentElement.classList.remove('lang-pending');
  }

  /* ------------------------------------------------------------
     書頁音效（Web Audio 合成，無外部音檔）
     ------------------------------------------------------------ */

  function getAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    return audioCtx;
  }

  function makePaperNoise(ctx, duration) {
    const sr = ctx.sampleRate;
    const length = Math.max(24, Math.floor(sr * duration));
    const buffer = ctx.createBuffer(1, length, sr);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const white = Math.random() * 2 - 1;
      last = last * 0.56 + white * 0.44;
      const flutter = 0.82 + 0.18 * Math.sin(2 * Math.PI * 13 * t + Math.random() * 0.03);
      const envelope = Math.pow(1 - t, 2.3) * Math.min(1, t * 34) * flutter;
      data[i] = last * envelope;
    }
    return buffer;
  }

  function playRustle(ctx, start, duration, volume, center, q = 0.65) {
    const src = ctx.createBufferSource();
    src.buffer = makePaperNoise(ctx, duration);
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = Math.max(260, center * 0.32);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = center;
    band.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(high);
    high.connect(band);
    band.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.03);
  }

  function playLowFlap(ctx, start, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, start);
    osc.frequency.exponentialRampToValueAtTime(58, start + 0.085);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.12);
  }

  function playPaperSound(kind = 'page') {
    if (!state.sound) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const run = () => {
      try {
        const now = ctx.currentTime + 0.008;
        if (kind === 'tick') {
          playRustle(ctx, now, 0.075, 0.06, 2900, 0.9);
          return;
        }
        if (kind === 'flip') {
          playRustle(ctx, now, 0.19, 0.08, 1900, 0.58);
          playRustle(ctx, now + 0.045, 0.13, 0.036, 1250, 0.7);
          playLowFlap(ctx, now, 0.02);
          return;
        }
        playRustle(ctx, now, 0.29, 0.1, 1350, 0.6);
        playRustle(ctx, now + 0.06, 0.18, 0.05, 1750, 0.75);
        playLowFlap(ctx, now, 0.025);
      } catch (e) {
        /* 音效失敗不影響操作 */
      }
    };
    if (ctx.state === 'suspended') {
      ctx.resume().then(run).catch(() => {});
    } else {
      run();
    }
  }

  function updateSoundToggle() {
    const btn = $('#soundToggle');
    if (!btn) return;
    btn.classList.toggle('is-muted', !state.sound);
    btn.setAttribute('aria-pressed', String(state.sound));
    btn.setAttribute('aria-label', state.sound ? '關閉音效' : '開啟音效');
  }

  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scrollTop() {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  /* ------------------------------------------------------------
     路由與三級視圖
     ------------------------------------------------------------ */

  function navigate(hash) {
    playPaperSound('page');
    const target = '#' + hash;
    if (location.hash === target) {
      handleRoute();
    } else {
      location.hash = hash;
    }
  }

  function handleRoute() {
    closeAllOverlays();
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    if (raw.startsWith('chapter/')) {
      const id = raw.split('/')[1];
      if (CHAPTER_BY_ID[id]) {
        openChapter(id);
      } else {
        location.hash = 'shelf';
      }
      return;
    }
    if (raw === 'shelf') {
      showShelf();
      return;
    }
    if (raw === 'library') {
      showLibrary();
      return;
    }
    if (raw === 'passages') {
      showPassageSearch();
      return;
    }
    showCover();
  }

  function setView(name) {
    $$('.view').forEach(view => view.classList.toggle('is-active', view.dataset.view === name));
    document.body.dataset.view = name;
    state.view = name;
    if (name !== 'reading') closeTray();
    if (name !== 'reading') closeDrawer();
    updateCrumb();
  }

  function updateCrumb() {
    let items = ['封面'];
    if (state.view === 'shelf') {
      items = ['封面', '書架'];
      if (state.volumeId && VOLUME_BY_ID[state.volumeId]) {
        const v = VOLUME_BY_ID[state.volumeId];
        items.push(v.no + ' ' + v.title);
      }
    } else if (state.view === 'reading' && state.chapterId) {
      const ch = chapterOf(state.chapterId);
      const v = volumeOfChapter(ch);
      items = ['書架', v.no + ' ' + v.title, ch.part + ' ' + ch.label];
    } else if (state.view === 'library') {
      items = ['封面', '解讀庫'];
    } else if (state.view === 'passages') {
      items = ['封面', '義理檢索'];
    }
    $('#crumb').innerHTML = items.map((item, i) =>
      `<span data-crumb${i === items.length - 1 ? ' aria-current="page"' : ''}>${esc(item)}</span>`
    ).join('');
  }

  function showCover() {
    setView('cover');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showShelf() {
    const fromReading = state.view === 'reading';
    setView('shelf');
    if (state.volumeId && VOLUME_BY_ID[state.volumeId]) {
      const v = VOLUME_BY_ID[state.volumeId];
      markChosenBook(v.id);
      renderVolumePanel(v);
      $('#volumePanel').hidden = false;
      $('#shelfInstruction').classList.add('is-quiet');
      if (fromReading) {
        setTimeout(() => {
          $('#volumePanel').scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
        }, 180);
      }
    } else {
      $('#volumePanel').hidden = true;
      $('#shelfInstruction').classList.remove('is-quiet');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openChapter(id) {
    const ch = chapterOf(id);
    if (!ch) return;
    const changed = state.chapterId !== id;
    if (changed) {
      state.chapterId = id;
      state.volumeId = ch.volume;
      state.selected = [];
      state.eraId = ERAS.find(era => eraEntries(ch, era.id).length)?.id || 'preqin';
      state.focus = 'general';
    }
    if (state.pendingEra) {
      if (eraEntries(ch, state.pendingEra).length) state.eraId = state.pendingEra;
      state.pendingEra = null;
    }
    if (!state.eraId || !eraEntries(ch, state.eraId).length) {
      state.eraId = ERAS.find(era => eraEntries(ch, era.id).length)?.id || 'preqin';
    }
    renderReading(ch);
    setView('reading');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showLibrary() {
    setView('library');
    renderLibrary();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showPassageSearch() {
    setView('passages');
    renderPassageSearch();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ------------------------------------------------------------
     書架
     ------------------------------------------------------------ */

  function renderShelf() {
    const heights = [304, 292, 316, 300, 286, 312, 297];
    const html = M.volumes.map((v, i) => {
      const chapters = CHAPTERS_BY_VOLUME[v.id] || [];
      const count = chapters.reduce((sum, ch) => sum + ch.entries.length, 0);
      return `
        <button class="book" type="button" role="listitem" data-volume="${esc(v.id)}"
          aria-label="${esc(v.no + ' ' + v.title + '，' + chapters.length + '章，' + count + '条章级解读')}"
          style="--book-color:${esc(v.color)};--book-color2:${esc(v.color2)};--book-h:${heights[i]}px">
          <span class="book-cap">${esc(v.no)}</span>
          <span class="book-title">${esc(v.title)}</span>
          <span class="book-sub">${esc(v.theme)}</span>
          <span class="book-count">${chapters.length} 章 · ${count} 條</span>
          <span class="book-seal">${esc(v.numeral)}</span>
          <span class="book-tag">孟學輯考</span>
        </button>`;
    }).join('');
    $('#shelfBooks').innerHTML = html;
    const totalEntries = M.chapters.reduce((sum, ch) => sum + ch.entries.length, 0);
    if ($('#shelfEntryTotal')) $('#shelfEntryTotal').textContent = totalEntries.toLocaleString('en-US');
  }

  function markChosenBook(id) {
    $$('.book').forEach(book => book.classList.toggle('is-chosen', book.dataset.volume === id));
  }

  function updateShelfInstruction() {
    const el = $('#shelfInstruction');
    if (!el) return;
    el.textContent = window.innerWidth <= 900
      ? '左右滑動書脊 · 輕點抽出一函'
      : '輕點書脊，抽出一函';
  }

  function renderVolumePanel(v) {
    const chapters = CHAPTERS_BY_VOLUME[v.id] || [];
    const totalEntries = chapters.reduce((sum, ch) => sum + ch.entries.length, 0);
    const search = $('#chapterSearch');
    if (search) search.value = '';
    if ($('#chapterSearchCount')) $('#chapterSearchCount').textContent = '';
    $('#volumeEyebrow').textContent = `${v.no} · ${v.theme} · ${chapters.length} 章`;
    $('#volumeTitle').textContent = v.title;
    $('#volumeBlurb').textContent = `${v.blurb} 共 ${chapters.length} 章、${totalEntries} 条章级解读。`;

    const groups = ['上', '下'].map(part => {
      const list = chapters.filter(ch => ch.part === part);
      if (!list.length) return '';
      return `
        <section class="chapter-group">
          <header class="chapter-group-head">
            <span class="part-seal">${esc(part)}</span>
            <h4>${esc(v.title + part)}</h4>
            <span class="group-count" data-count="${list.length}">${list.length} 章</span>
          </header>
          <div class="chapter-grid">
            ${list.map(ch => `
              <button class="chapter-chip${ch.curated ? ' is-curated' : ''}" type="button"
                data-chapter="${esc(ch.id)}" title="${esc(ch.excerpt)}"
                data-search="${esc((ch.label + ' ' + ch.title + ' ' + ch.theme + ' ' + ch.excerpt).toLowerCase())}">
                <span class="chip-no">${ch.number}</span>
                <h5>${esc(ch.label)} <em>${ch.entries.length} 条</em></h5>
                <p>${esc(ch.theme)}</p>
              </button>`).join('')}
          </div>
        </section>`;
    }).join('');
    $('#chapterPick').innerHTML = `<div class="chapter-groups">${groups}</div>`;
  }

  function filterChapters() {
    const input = $('#chapterSearch');
    if (!input) return;
    const q = input.value.trim().toLowerCase();
    const chips = $$('#chapterPick .chapter-chip');
    let count = 0;
    chips.forEach(chip => {
      const matched = !q || (chip.dataset.search || '').includes(q);
      chip.hidden = !matched;
      if (matched) count++;
    });
    $$('#chapterPick .chapter-group').forEach(group => {
      const visible = $$('.chapter-chip:not([hidden])', group).length;
      group.hidden = !visible;
      const count = $('.group-count', group);
      if (count) count.textContent = q ? `${visible} 章` : `${count.dataset.count} 章`;
    });
    const label = $('#chapterSearchCount');
    if (label) label.textContent = q ? `${count} 章` : '';
  }

  function selectVolume(id, { scroll = true } = {}) {
    const v = VOLUME_BY_ID[id];
    if (!v) return;
    playPaperSound('page');
    state.volumeId = id;
    markChosenBook(id);
    renderVolumePanel(v);
    const panel = $('#volumePanel');
    panel.hidden = false;
    $('#shelfInstruction').classList.add('is-quiet');
    updateCrumb();
    if (scroll) {
      setTimeout(() => {
        panel.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
      }, 80);
    }
  }

  function closeVolume() {
    playPaperSound('flip');
    state.volumeId = null;
    $('#volumePanel').hidden = true;
    $('#shelfInstruction').classList.remove('is-quiet');
    $$('.book').forEach(book => book.classList.remove('is-chosen'));
    updateCrumb();
  }

  /* ------------------------------------------------------------
     全書解讀庫
     ------------------------------------------------------------ */

  function rebuildDerivedData() {
    ALL_ENTRIES.clear();
    M.chapters.forEach(c => c.entries.forEach(e => ALL_ENTRIES.set(e.id, { ...e, chapter: c })));
    const sorted = [...ALL_ENTRIES.values()].sort((a, b) => {
      const va = VOLUME_ORDER[a.chapter.volume] ?? 99;
      const vb = VOLUME_ORDER[b.chapter.volume] ?? 99;
      if (va !== vb) return va - vb;
      if (a.chapter.part !== b.chapter.part) return (PART_ORDER[a.chapter.part] ?? 9) - (PART_ORDER[b.chapter.part] ?? 9);
      if (a.chapter.number !== b.chapter.number) return a.chapter.number - b.chapter.number;
      const ea = ERA_ORDER.indexOf(a.era);
      const eb = ERA_ORDER.indexOf(b.era);
      if (ea !== eb) return ea - eb;
      return a.author.localeCompare(b.author, 'zh-Hant');
    });
    LIBRARY_ENTRIES.length = 0;
    sorted.forEach(entry => LIBRARY_ENTRIES.push(entry));
    AUTHOR_STATS.clear();
    LIBRARY_ENTRIES.forEach(entry => {
      if (!AUTHOR_STATS.has(entry.author)) {
        AUTHOR_STATS.set(entry.author, { count: 0, books: new Set(), eras: new Set() });
      }
      const stat = AUTHOR_STATS.get(entry.author);
      stat.count += 1;
      stat.books.add(entry.chapter.volume);
      stat.eras.add(entry.era);
    });
    // 重建篩選器，令新增／刪除後的人數與計數同步
    if ($('#libraryEras') && $('#libraryEras').children.length) {
      $('#libraryEras').innerHTML = '';
      $('#libraryAuthor').innerHTML = '';
      $('#libraryVolume').innerHTML = '';
      buildLibraryControls();
      syncLibraryControls();
    }
  }

  function libraryFiltered() {
    const rawQuery = state.libraryQuery.trim().toLowerCase();
    const querySimp = toSimp ? toSimp(rawQuery).toLowerCase() : rawQuery;
    const queryTrad = toTrad ? toTrad(rawQuery).toLowerCase() : rawQuery;
    return LIBRARY_ENTRIES.filter(entry => {
      if (state.libraryEra !== 'all' && entry.era !== state.libraryEra) return false;
      if (state.libraryVolume !== 'all' && entry.chapter.volume !== state.libraryVolume) return false;
      if (state.libraryAuthor !== 'all' && entry.author !== state.libraryAuthor) return false;
      if (!rawQuery) return true;
      const haystack = [
        entry.author, entry.work, entry.school, entry.stance, entry.summary, entry.method,
        ...(entry.keywords || []),
        entry.quote, entry.chapter.title, entry.chapter.theme, entry.chapter.passage
      ].join(' ').toLowerCase();
      return haystack.includes(rawQuery) || haystack.includes(querySimp) || haystack.includes(queryTrad);
    });
  }

  function buildLibraryControls() {
    if ($('#libraryEras').children.length) return;
    const eraButtons = [{ id: 'all', name: '全部', count: LIBRARY_ENTRIES.length }]
      .concat(ERAS.map(era => ({
        id: era.id,
        name: era.name,
        count: LIBRARY_ENTRIES.filter(entry => entry.era === era.id).length
      })));
    $('#libraryEras').innerHTML = eraButtons.map(era => `
      <button class="library-era-btn" type="button" data-library-era="${esc(era.id)}">
        ${esc(era.name)}<b>${era.count}</b>
      </button>`).join('');
    $('#libraryVolume').innerHTML = '<option value="all">全部七篇</option>' + M.volumes.map(v => {
      const count = LIBRARY_ENTRIES.filter(entry => entry.chapter.volume === v.id).length;
      return `<option value="${esc(v.id)}">${esc(v.no + ' ' + v.title)}（${count}）</option>`;
    }).join('');
    const authors = [...AUTHOR_STATS.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], 'zh-Hant'));
    $('#libraryAuthor').innerHTML = '<option value="all">全部解讀者</option>' + authors.map(([name, stat]) =>
      `<option value="${esc(name)}">${esc(name)}（${stat.count}）</option>`
    ).join('');
    $('#libStatEntries').textContent = LIBRARY_ENTRIES.length.toLocaleString('en-US');
    $('#libStatChapters').textContent = M.chapters.length.toLocaleString('en-US');
    $('#libStatAuthors').textContent = AUTHOR_STATS.size.toLocaleString('en-US');
    $('#libStatSource').textContent = LIBRARY_ENTRIES.filter(entry => entry.quote).length.toLocaleString('en-US');
  }

  function syncLibraryControls() {
    $$('#libraryEras [data-library-era]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.libraryEra === state.libraryEra);
    });
    if ($('#libraryVolume').value !== state.libraryVolume) $('#libraryVolume').value = state.libraryVolume;
    if ($('#libraryAuthor').value !== state.libraryAuthor) $('#libraryAuthor').value = state.libraryAuthor;
  }

  function renderLibraryCard(entry) {
    const era = ERA_BY_ID[entry.era];
    const volume = volumeOfChapter(entry.chapter);
    return `
      <article class="lib-card">
        <div class="lib-card-top">
          <span class="lib-era-tag">${esc(era.name)}</span>
          ${entry.isUser ? '<span class="lib-user-badge">我的</span>' : ''}
          ${entry.isTextSource ? '<span class="lib-user-badge lib-source-badge">原典</span>' : entry.isModernNote ? '<span class="lib-user-badge lib-modern-badge">譯注</span>' : entry.isSource ? `<span class="lib-user-badge lib-source-badge">${entry.isThemeSource ? '對讀' : '原書'}</span>` : ''}
          ${entry.isResearch ? `<span class="lib-user-badge lib-research-badge">${entry.isTranslation ? '英譯' : '研究'}</span>` : ''}
          <button class="lib-chapter-link" type="button" data-lib-entry="${esc(entry.id)}" title="前往章頁">${esc(volume.no)} · ${esc(entry.chapter.title)}</button>
        </div>
        <h3 class="lib-author">${esc(entry.author)}</h3>
        <p class="lib-work">${esc(entry.work)}</p>
        <p class="lib-school">${esc(entry.school)}</p>
        <p class="lib-summary">${esc(entry.summary || entry.quote || '')}</p>
        <div class="lib-foot">
          <div class="lib-keywords">${(entry.keywords || []).slice(0, 3).map(k => `<span class="lib-keyword">${esc(k)}</span>`).join('')}</div>
          <button class="lib-open" type="button" data-lib-entry="${esc(entry.id)}">展卷 →</button>
        </div>
      </article>`;
  }

  function renderLibrary() {
    buildLibraryControls();
    syncLibraryControls();
    const filtered = libraryFiltered();
    const shown = filtered.slice(0, state.libraryLimit);
    $('#libraryCount').textContent = filtered.length.toLocaleString('en-US');
    const bits = [];
    if (state.libraryAuthor !== 'all' && AUTHOR_STATS.has(state.libraryAuthor)) {
      const stat = AUTHOR_STATS.get(state.libraryAuthor);
      bits.push(`${state.libraryAuthor} · ${stat.books.size} 篇`);
    }
    if (state.libraryEra !== 'all') bits.push(eraName(state.libraryEra));
    if (state.libraryVolume !== 'all' && VOLUME_BY_ID[state.libraryVolume]) bits.push(VOLUME_BY_ID[state.libraryVolume].no + ' ' + VOLUME_BY_ID[state.libraryVolume].title);
    bits.push('按章節與時代');
    $('#libraryFilterNote').textContent = bits.join(' · ');
    if (!filtered.length) {
      $('#libraryList').innerHTML = '<div class="library-empty">沒有符合條件的解讀，請放寬檢索詞或清除篩選。</div>';
    } else {
      $('#libraryList').innerHTML = shown.map(renderLibraryCard).join('');
    }
    const hasMore = filtered.length > state.libraryLimit;
    $('#libraryMore').hidden = !hasMore;
    $('#libraryEnd').hidden = filtered.length === 0 || hasMore;
  }

  function openLibraryEntry(id) {
    const entry = ALL_ENTRIES.get(id);
    if (!entry) return;
    state.pendingEra = entry.era;
    navigate('chapter/' + entry.chapter.id);
  }

  function resetLibraryFilters() {
    state.libraryEra = 'all';
    state.libraryVolume = 'all';
    state.libraryAuthor = 'all';
    state.libraryQuery = '';
    state.libraryLimit = 24;
    $('#librarySearch').value = '';
    renderLibrary();
  }

  /* ------------------------------------------------------------
     孟子義理檢索（原文 + 解讀 + 本地語義擴展）
     ------------------------------------------------------------ */

  const SEMANTIC_CONCEPTS = [
    {
      keys: ['亲亲相隐', '親親相隱', '父子相隐', '父子相隱', '窃负而逃', '竊負而逃', '桃应', '桃應', '瞽瞍杀人', '瞽瞍殺人'],
      terms: ['亲亲', '親親', '相隐', '相隱', '窃负而逃', '竊負而逃', '桃应', '桃應', '瞽瞍杀人', '瞽瞍殺人', '父子', '孝', '皋陶', '法治', '人情', '经权'],
      chapters: ['jx-a-35'],
      note: '《孟子》原文沒有「親親相隱」四字，但《盡心上》第三十五章「桃應問曰：舜為天子，皋陶為士，瞽瞍殺人，則如之何」正是親情與法治衝突的經典場景。孟子答以舜「竊負而逃」，此章常與《論語》「父為子隱，子為父隱」並論。'
    },
    {
      keys: ['性善', '性善论', '性善論', '人性', '四端', '性恶', '性惡'],
      terms: ['性善', '性善论', '性恶', '人性', '四端', '恻隐', '羞恶', '辞让', '是非', '良知', '良能', '尽心', '知性', '养性', '湍水'],
      chapters: ['gsc-a-06', 'gz-a-01', 'gz-a-02', 'gz-a-06', 'jx-a-01'],
      note: '孟子道性善，以四端說仁義禮智，並以「盡心—知性—知天」建立心性工夫。檢索時可並看《公孫丑上》第六章四端章、《告子上》諸章及《盡心上》第一章。'
    },
    {
      keys: ['仁政', '王道', '保民而王', '制民之产', '制民之產', '民本'],
      terms: ['仁政', '王道', '保民而王', '制民之产', '恒产', '恒心', '民本', '得道多助', '庖有肥肉', '率兽食人', '五亩之宅', '百亩之田'],
      chapters: ['lhw-a-01', 'lhw-a-05', 'lhw-a-07', 'gsc-a-05'],
      note: '仁政是孟子政治思想的核心：從「保民而王」到「制民之產」，把仁義落實在井田、賦稅、教化與民生上，與「王道」互相支撐。'
    },
    {
      keys: ['义利', '義利', '义利之辨', '義利之辨', '何必曰利', '上下交征利'],
      terms: ['义利', '仁义', '上下交征利', '何必曰利', '以义为利', '利'],
      chapters: ['lhw-a-01'],
      note: '《梁惠王上》第一章「王何必曰利，亦有仁義而已矣」是義利之辨的總綱；孟子並非不談利，而是以仁義為長遠之大利。'
    },
    {
      keys: ['浩然之气', '浩然之氣', '知言养气', '知言養氣', '养气', '養氣', '不动心', '不動心'],
      terms: ['浩然之气', '知言', '养气', '持志', '集义', '不动心', '气'],
      chapters: ['gsc-a-02'],
      note: '《公孫丑上》第二章論「浩然之氣」：配義與道、集義所生，非義襲而取；與「知言」「持志」共同構成孟子的修養工夫。'
    },
    {
      keys: ['四端', '恻隐之心', '惻隱之心', '不忍人之心', '恻隐', '惻隱'],
      terms: ['四端', '恻隐', '羞恶', '辞让', '是非', '不忍人之心', '仁之端', '义之端', '礼之端', '智之端'],
      chapters: ['gsc-a-06'],
      note: '四端是性善論的經驗根據：見孺子入井而生惻隱，由此推擴為仁義禮智。'
    },
    {
      keys: ['尽心知性', '盡心知性', '尽心', '盡心', '存心养性', '存心養性', '知性', '养性', '養性'],
      terms: ['尽心', '知性', '存心', '养性', '事天', '立命', '知其性'],
      chapters: ['jx-a-01'],
      note: '「盡其心者，知其性也；知其性，則知天矣」把心、性、天連成一體，是孟子心性工夫的綱領。'
    },
    {
      keys: ['民贵君轻', '民貴君輕', '民为贵', '民為貴', '民本', '社稷次之'],
      terms: ['民为贵', '民贵君轻', '社稷次之', '君为轻', '得乎丘民', '民本'],
      chapters: ['jx-b-14'],
      note: '《盡心下》第十四章「民為貴，社稷次之，君為輕」是孟子民本政治的著名表述。'
    },
    {
      keys: ['经权', '經權', '权变', '權變', '嫂溺', '男女授受不亲', '男女授受不親'],
      terms: ['经权', '权变', '嫂溺', '援之以手', '男女授受不亲', '礼与权'],
      chapters: ['ll-a-17'],
      note: '《離婁上》第十七章以「嫂溺援之以手」說明禮有經有權；孟子不主張死守禮文，而強調在具體情境中權衡仁義。'
    },
    {
      keys: ['大丈夫', '富贵不能淫', '富貴不能淫', '贫贱不能移', '貧賤不能移', '威武不能屈'],
      terms: ['大丈夫', '富贵不能淫', '贫贱不能移', '威武不能屈', '妾妇之道'],
      chapters: ['twg-b-02'],
      note: '《滕文公下》第二章以「富貴不能淫，貧賤不能移，威武不能屈」定義大丈夫，與「妾婦之道」形成對照。'
    },
    {
      keys: ['舍生取义', '捨生取義', '舍生而取义', '舍生而取義', '鱼与熊掌', '魚與熊掌', '熊掌'],
      terms: ['舍生取义', '舍生而取义', '鱼与熊掌', '熊掌', '万钟', '一箪食'],
      chapters: ['gz-a-10'],
      note: '《告子上》第十章以魚與熊掌設喻，說明「生亦我所欲，義亦我所欲」，當二者不可兼得時，捨生而取義。'
    },
    {
      keys: ['天时地利人和', '天時地利人和', '天时不如地利', '天時不如地利', '得道多助', '人和'],
      terms: ['天时', '地利', '人和', '得道多助', '失道寡助', '域民不以封疆之界'],
      chapters: ['gsc-b-01'],
      note: '《公孫丑下》第一章以天時、地利、人和三層比較，最終歸於「得道者多助，失道者寡助」。'
    },
    {
      keys: ['生于忧患', '生於憂患', '死于安乐', '死於安樂', '忧患', '憂患'],
      terms: ['生于忧患', '死于安乐', '忧患', '安乐', '天将降大任'],
      chapters: ['gz-b-15'],
      note: '《告子下》第十五章以舜、傅說、膠鬲等起於困厄，說明「生於憂患而死於安樂」。'
    },
    {
      keys: ['禅让', '禪讓', '天与', '天與', '天命', '尧舜', '堯舜'],
      terms: ['禅让', '天与', '民心', '天命', '尧舜', '天与之', '天受之', '民受之'],
      chapters: ['wz-a-05', 'wz-a-06'],
      note: '《萬章上》第五、六章以「天與之」與「民受之」解釋堯舜禪讓，天命並非神祕授受，而是民意與事實驗證。'
    },
    {
      keys: ['汤武革命', '湯武革命', '革命', '诛一夫', '誅一夫', '独夫', '獨夫', '武王'],
      terms: ['革命', '诛一夫', '独夫', '纣', '武王', '汤武', '贼仁者谓之贼'],
      chapters: ['lhw-b-08'],
      note: '《梁惠王下》第八章「賊仁者謂之賊，賊義者謂之殘」，孟子以「誅一夫紂」回應湯武革命的合法性。'
    },
    {
      keys: ['井田', '制民之产', '制民之產', '恒产', '恆產', '五亩之宅', '五畝之宅'],
      terms: ['井田', '五亩之宅', '百亩之田', '制民之产', '恒产', '恒心'],
      chapters: ['twg-a-03'],
      note: '《滕文公上》第三章論井田、制民之產與恒產恒心；孟子把經濟制度視為仁政的基礎。'
    }
  ];

  function passageSentences(text) {
    const clean = String(text || '').replace(/\s+/g, '');
    return clean.split(/(?<=[。！？；])/).map(s => s.trim()).filter(Boolean);
  }

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function simplifySearchText(text) {
    try { return toSimp ? toSimp(String(text || '')) : String(text || ''); } catch (e) { return String(text || ''); }
  }

  function passageQueryVariants() {
    const raw = state.passageQuery.trim();
    if (!raw) return [];
    const list = [raw];
    if (toSimp) list.push(toSimp(raw));
    if (toTrad) list.push(toTrad(raw));
    return [...new Set(list.filter(Boolean).map(s => s.toLowerCase()))];
  }

  function highlightPassage(text, variants) {
    let html = esc(text);
    [...new Set(variants.filter(Boolean))].sort((a, b) => b.length - a.length).forEach(variant => {
      const rx = new RegExp(escapeRegExp(variant), 'gi');
      html = html.replace(rx, match => `<mark>${match}</mark>`);
    });
    return html;
  }

  function conceptForQuery(query) {
    const q = simplifySearchText(query).toLowerCase();
    if (!q) return null;
    return SEMANTIC_CONCEPTS.find(c => c.keys.some(k => {
      const key = simplifySearchText(k).toLowerCase();
      return q === key || q.includes(key) || (q.length >= 2 && key.includes(q));
    })) || null;
  }

  function dataRelatedTerms(qVariants, conceptTerms) {
    if (!state.semanticOn) return [];
    const counts = new Map();
    LIBRARY_ENTRIES.forEach(entry => {
      const text = [entry.quote, entry.summary, (entry.keywords || []).join(' '), entry.chapter.theme].join(' ');
      const lower = text.toLowerCase();
      if (!qVariants.some(v => lower.includes(v))) return;
      (entry.keywords || []).forEach(k => counts.set(k, (counts.get(k) || 0) + 1));
      (entry.chapter.themeTerms || []).forEach(k => counts.set(k, (counts.get(k) || 0) + 1));
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).filter(k => k && k.length >= 2).slice(0, 6);
  }

  function termWeights(terms) {
    const docs = LIBRARY_ENTRIES;
    const total = docs.length || 1;
    const df = new Map(terms.map(t => [t, 0]));
    docs.forEach(entry => {
      const text = [entry.quote, entry.summary, (entry.keywords || []).join(' '), entry.chapter.theme].join(' ').toLowerCase();
      terms.forEach(t => { if (text.includes(t)) df.set(t, df.get(t) + 1); });
    });
    const weights = {};
    terms.forEach(t => { weights[t] = Math.log((total + 1) / (df.get(t) + 1)) + 0.35; });
    return weights;
  }

  function semanticSearchInfo() {
    const query = state.passageQuery.trim();
    const qVariants = passageQueryVariants();
    if (!query || !state.semanticOn) return { query, qVariants, terms: [], coreTerms: [], relatedTerms: [], weights: {}, concept: null, note: '', chapters: [], apiUsed: false };
    const concept = conceptForQuery(query);
    const ai = state.aiExpansion && state.aiExpansion.query === query ? state.aiExpansion : null;
    const clean = list => [...new Set(list.map(t => simplifySearchText(t)).filter(t => t && t.length >= 2))];
    const conceptTerms = clean(concept ? concept.terms : []);
    const aiTerms = clean(ai ? ai.terms : []);
    const dataTerms = clean(dataRelatedTerms(qVariants, conceptTerms));
    const coreTerms = clean([
      ...aiTerms.slice(0, 5),
      ...conceptTerms.slice(0, 5),
      ...(concept ? [] : dataTerms.slice(0, 5))
    ]);
    const relatedTerms = clean([...aiTerms.slice(5), ...conceptTerms.slice(5), ...dataTerms]).filter(t => !coreTerms.includes(t));
    const terms = [...coreTerms, ...relatedTerms].slice(0, 18);
    const chapters = [...new Set([...(concept ? concept.chapters : []), ...(ai ? ai.chapters : [])])];
    const notes = [concept ? concept.note : '', ai ? ai.note : ''].filter(Boolean);
    return { query, qVariants, terms, coreTerms, relatedTerms, weights: termWeights(terms), concept, note: notes.join('\n\n'), chapters, apiUsed: Boolean(ai) };
  }

  function semanticPassageResults(info) {
    if (!info.query) return [];
    const results = [];
    const coreSet = info.coreTerms.map(t => simplifySearchText(t).toLowerCase());
    M.chapters.forEach(ch => {
      const sentences = passageSentences(ch.passage);
      const exact = new Set();
      sentences.forEach(sentence => {
        const lower = sentence.toLowerCase();
        const hit = info.qVariants.find(v => lower.includes(v));
        if (hit) {
          exact.add(sentence);
          results.push({ chapter: ch, sentence, hit, type: 'exact', score: 300 });
        }
      });
      if (!state.semanticOn || !coreSet.length) return;
      if (info.chapters.length && !info.chapters.includes(ch.id)) return;
      const isConceptChapter = info.chapters.includes(ch.id);
      const chosen = sentences.find(s => coreSet.some(t => s.toLowerCase().includes(t)));
      if (chosen && !exact.has(chosen)) {
        const matched = coreSet.find(t => chosen.toLowerCase().includes(t)) || '';
        const weight = info.weights[matched] || 0.35;
        results.push({ chapter: ch, sentence: chosen, hit: matched, type: 'semantic', score: (isConceptChapter ? 240 : 130) + weight * 10 });
      }
    });
    results.sort((a, b) => b.score - a.score);
    const max = results[0]?.score || 1;
    results.forEach(r => { r.relevance = Math.max(1, Math.min(100, Math.round(r.score / max * 100))); });
    return results;
  }

  function semanticEntryResults(info) {
    if (!info.query) return [];
    const coreTerms = info.coreTerms.map(t => t.toLowerCase());
    const relatedTerms = info.relatedTerms.map(t => t.toLowerCase());
    const results = [];
    LIBRARY_ENTRIES.forEach(entry => {
      const quote = String(entry.quote || '').toLowerCase();
      const summary = String(entry.summary || '').toLowerCase();
      const keywords = (entry.keywords || []).join(' ').toLowerCase();
      const meta = [entry.author, entry.work, entry.school, entry.chapter.title, entry.chapter.theme, (entry.chapter.themeTerms || []).join(' ')].join(' ').toLowerCase();
      let score = 0;
      let strong = false;
      info.qVariants.forEach(v => {
        if (quote.includes(v)) { score += 260; strong = true; }
        if (keywords.includes(v)) { score += 200; strong = true; }
        if (summary.includes(v)) { score += 130; strong = true; }
        if (meta.includes(v)) { score += 70; strong = true; }
      });
      coreTerms.forEach(t => {
        const w = info.weights[t] || 1;
        if (quote.includes(t)) { score += 70 * w; strong = true; }
        if (keywords.includes(t)) { score += 55 * w; strong = true; }
        if (summary.includes(t)) { score += 35 * w; strong = true; }
        if (meta.includes(t)) { score += 15 * w; }
      });
      const conceptMatch = info.chapters.includes(entry.chapter.id);
      if (conceptMatch) { score += 1000; strong = true; }
      if (!strong) return;
      relatedTerms.forEach(t => {
        const w = info.weights[t] || 1;
        if (quote.includes(t)) score += 9 * w;
        if (keywords.includes(t)) score += 7 * w;
        if (summary.includes(t)) score += 4 * w;
        if (meta.includes(t)) score += 2 * w;
      });
      results.push({ entry, score });
    });
    results.sort((a, b) => b.score - a.score);
    const max = results[0]?.score || 1;
    results.forEach(r => { r.relevance = Math.max(1, Math.min(100, Math.round(r.score / max * 100))); });
    return results;
  }

  function renderSemanticPanel(info) {
    const panel = $('#semanticPanel');
    if (!info.query || !state.semanticOn || (!info.terms.length && !info.note && !state.aiLoading && !state.aiError)) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    const chapterButtons = info.chapters.map(id => CHAPTER_BY_ID[id]).filter(Boolean).map(ch => {
      const v = volumeOfChapter(ch);
      return `<button class="semantic-chapter-btn" type="button" data-search-chapter="${esc(ch.id)}">${esc(v.no)} · ${esc(ch.title)} ${esc(ch.label)}</button>`;
    }).join('');
    const modelLabel = info.apiUsed ? '本地 + API 義理擴展' : '本地語義網絡';
    const apiState = state.aiLoading ? ' · API 擴展中…' : (state.aiError ? ' · API 失敗' : (aiConfigReady() ? ' · AI 接口已設定' : ''));
    panel.hidden = false;
    panel.innerHTML = `
      <div class="semantic-panel-head">
        <span class="ai-badge">AI 義理聯想</span>
        <span class="semantic-panel-note">${modelLabel}${apiState}</span>
      </div>
      <p class="semantic-query">檢索「${esc(info.query)}」的義理關聯</p>
      ${state.aiError ? `<p class="semantic-api-error">API 擴展失敗：${esc(state.aiError)}。以下仍為本地檢索結果。</p>` : ''}
      ${info.note ? `<p class="semantic-note">${esc(info.note)}</p>` : ''}
      ${info.terms.length ? `<div class="semantic-terms">${info.terms.map(t => `<button class="semantic-term${info.coreTerms.includes(t) ? ' is-core' : ''}" type="button" data-search-term="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${chapterButtons ? `<div class="semantic-chapters"><span>相關章節</span>${chapterButtons}</div>` : ''}`;
  }

  function renderPassageSearch() {
    const query = state.passageQuery.trim();
    const overall = $('#searchOverall');
    const countEl = $('#passageSearchCount');
    const entryCount = $('#entrySearchCount');
    const list = $('#passageResults');
    const entryList = $('#entrySearchResults');
    const more = $('#passageMore');
    const entryMore = $('#entrySearchMore');
    if (!query) {
      overall.textContent = '輸入檢索詞，查找原文與解讀';
      countEl.textContent = '輸入檢索詞後列出相關原文';
      entryCount.textContent = '輸入檢索詞後列出相關義理解讀';
      list.innerHTML = '<div class="passage-empty">例如輸入「親親相隱」「性善」「義利」或「浩然之氣」。</div>';
      entryList.innerHTML = '';
      $('#semanticPanel').hidden = true;
      more.hidden = true;
      entryMore.hidden = true;
      return;
    }
    const info = semanticSearchInfo();
    renderSemanticPanel(info);
    const passages = semanticPassageResults(info);
    const entries = semanticEntryResults(info);
    const passageChapters = new Set(passages.map(r => r.chapter.id)).size;
    const entryChapters = new Set(entries.map(r => r.entry.chapter.id)).size;
    const shownPassages = passages.slice(0, state.passageLimit);
    const shownEntries = entries.slice(0, state.entrySearchLimit);
    overall.textContent = `原文 ${passages.length} 段 · 解讀 ${entries.length} 條`;
    countEl.textContent = `共 ${passages.length} 段 · 跨 ${passageChapters} 章${passages.length > shownPassages.length ? ` · 已顯示 ${shownPassages.length}` : ''}`;
    entryCount.textContent = `共 ${entries.length} 條 · 跨 ${entryChapters} 章${entries.length > shownEntries.length ? ` · 已顯示 ${shownEntries.length}` : ''}`;
    list.innerHTML = shownPassages.length ? shownPassages.map(({ chapter, sentence, hit, type, relevance }) => {
      const v = volumeOfChapter(chapter);
      return `
        <article class="passage-result" data-passage-chapter="${esc(chapter.id)}">
          <div class="passage-result-top">
            <span class="passage-result-loc"><b>${esc(v.no)}</b> · ${esc(chapter.title)} ${esc(chapter.label)}</span>
            <span class="passage-result-theme">${type === 'exact' ? '字面命中' : '義理關聯'} · 相關度 ${relevance}%${hit ? ` · ${esc(hit)}` : ''}</span>
          </div>
          <blockquote>${highlightPassage(sentence, type === 'exact' ? info.qVariants : [hit, ...info.qVariants])}</blockquote>
          <div class="passage-result-foot">
            <button class="passage-result-open" type="button" data-passage-chapter="${esc(chapter.id)}">直達章頁 →</button>
          </div>
        </article>`;
    }).join('') : '<div class="passage-empty">沒有找到相關《孟子》原文；可關閉 AI 聯想或改用更短詞語。</div>';
    entryList.innerHTML = shownEntries.length ? shownEntries.map(({ entry, relevance }) => {
      const ch = entry.chapter;
      const v = volumeOfChapter(ch);
      const summary = excerptText(entry.summary || '', 110);
      const quote = excerptText(entry.quote || '', 120);
      const highlights = [...info.qVariants, ...info.terms.map(t => simplifySearchText(t))];
      return `
        <article class="semantic-entry" data-entry-chapter="${esc(ch.id)}" data-entry-era="${esc(entry.era)}">
          <div class="semantic-entry-top">
            <span class="semantic-entry-person"><b>${esc(entry.author)}</b><em>${esc(eraName(entry.era))}</em></span>
            <span class="semantic-entry-loc">${esc(v.no)} · ${esc(ch.title)} ${esc(ch.label)} · 相關度 ${relevance}%</span>
          </div>
          <p class="semantic-entry-summary">${highlightPassage(summary, highlights)}</p>
          ${quote ? `<blockquote class="semantic-entry-quote">${highlightPassage(quote, highlights)}</blockquote>` : ''}
          <div class="semantic-entry-foot">
            <span>${esc(entry.work || '')}</span>
            <button class="passage-result-open" type="button" data-entry-chapter="${esc(ch.id)}" data-entry-era="${esc(entry.era)}">直達章頁 →</button>
          </div>
        </article>`;
    }).join('') : '<div class="passage-empty">沒有找到相關義理解讀。</div>';
    more.hidden = passages.length <= state.passageLimit;
    entryMore.hidden = entries.length <= state.entrySearchLimit;
  }

  function aiConfigReady() {
    const c = state.aiConfig;
    return Boolean(c && c.enabled && c.apiKey && c.baseUrl && c.model);
  }

  function aiEndpoint(base) {
    let url = String(base || '').trim().replace(/\/+$/, '');
    if (!/\/chat\/completions$/.test(url)) url += '/chat/completions';
    return url;
  }

  async function aiChat(config, messages, maxTokens = 600, signal) {
    const res = await fetch(aiEndpoint(config.baseUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model: config.model, messages, temperature: 0.2, max_tokens: maxTokens }),
      signal
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 140)}`);
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('接口回傳的不是 JSON'); }
    return data.choices?.[0]?.message?.content || data.choices?.[0]?.text || '';
  }

  function parseAiExpansion(content) {
    let text = String(content || '').trim();
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
    let obj;
    try { obj = JSON.parse(text); } catch (e) {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try { obj = JSON.parse(text.slice(start, end + 1)); } catch (e2) { /* fall through */ }
      }
    }
    if (!obj || typeof obj !== 'object') throw new Error('AI 回傳格式無法解析');
    const terms = Array.isArray(obj.terms) ? obj.terms.map(x => String(x).trim()).filter(Boolean).slice(0, 14) : [];
    const chapters = Array.isArray(obj.chapters) ? obj.chapters.map(x => String(x).trim()).filter(Boolean).slice(0, 4) : [];
    const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 500) : '';
    return { terms, chapters, note };
  }

  function resolveChapterRefs(refs) {
    const out = [];
    (refs || []).forEach(ref => {
      if (CHAPTER_BY_ID[ref]) { out.push(ref); return; }
      const s = simplifySearchText(ref).replace(/[《》\s·「」『』]/g, '');
      const ch = M.chapters.find(c => {
        const title = simplifySearchText(c.title).replace(/\s/g, '');
        const label = simplifySearchText(c.label).replace(/\s/g, '');
        return s.includes(title + label) || s === title + label || s === label;
      });
      if (ch) out.push(ch.id);
    });
    return [...new Set(out)];
  }

  function clearAiState() {
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    if (state.aiAbort) { state.aiAbort.abort(); state.aiAbort = null; }
    state.aiExpansion = null;
    state.aiError = '';
    state.aiLoading = false;
    state.aiSeq += 1;
  }

  function scheduleAiExpansion() {
    const query = state.passageQuery.trim();
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    if (state.aiAbort) { state.aiAbort.abort(); state.aiAbort = null; }
    state.aiExpansion = null;
    state.aiError = '';
    state.aiLoading = false;
    state.aiSeq += 1;
    if (!query || !state.semanticOn || !aiConfigReady()) {
      renderPassageSearch();
      return;
    }
    state.aiLoading = true;
    renderPassageSearch();
    state.aiTimer = setTimeout(() => requestAiExpansion(query), 650);
  }

  async function requestAiExpansion(query) {
    const seq = state.aiSeq;
    const controller = new AbortController();
    state.aiAbort = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);
    const prompt = `你是《孟子》義理檢索助手。請只返回一個 JSON 物件，不要 markdown、不要解釋。格式為：{"terms":["..."],"chapters":["..."],"note":"..."}。\n檢索詞：${query}\n要求：\n1. terms 給 5-10 個與檢索詞在義理上相關的詞語，可包含《孟子》原文詞、同義詞、相關概念（如親親相隱可聯想到桃應、竊負而逃、父子、經權）。\n2. chapters 列出《孟子》最相關的章節 1-3 個，用「篇名+第X章」格式，例如「盡心上第三十五章」。\n3. note 用繁體中文 100-180 字說明此詞與《孟子》的義理關聯；不得虛構《孟子》原文。`;
    try {
      const content = await aiChat(state.aiConfig, [
        { role: 'system', content: '你是嚴謹的中國哲學文獻檢索助手，只輸出有效 JSON。' },
        { role: 'user', content: prompt }
      ], 600, controller.signal);
      if (seq !== state.aiSeq || state.passageQuery.trim() !== query) return;
      const parsed = parseAiExpansion(content);
      state.aiExpansion = { query, terms: parsed.terms, chapters: resolveChapterRefs(parsed.chapters), note: parsed.note };
      state.aiError = '';
    } catch (e) {
      if (seq !== state.aiSeq) return;
      state.aiError = e && e.name === 'AbortError' ? '請求逾時或已取消' : (e && e.message ? e.message : '未知錯誤');
    } finally {
      clearTimeout(timeout);
      if (seq === state.aiSeq) {
        state.aiLoading = false;
        state.aiAbort = null;
        state.aiTimer = null;
        renderPassageSearch();
      }
    }
  }

  function updateAiApiStatus() {
    const el = $('#aiApiStatus');
    if (!el) return;
    const c = state.aiConfig;
    el.textContent = !c || !c.apiKey ? '未設定' : (c.enabled ? '已啟用' : '已停用');
  }

  function openAiApiModal() {
    playPaperSound('page');
    lastFocused = document.activeElement;
    const c = state.aiConfig;
    $('#aiApiBase').value = c.baseUrl;
    $('#aiApiModel').value = c.model;
    $('#aiApiKey').value = c.apiKey;
    $('#aiApiEnable').checked = c.enabled;
    $('#aiApiTestStatus').textContent = '';
    $('#aiApiTestStatus').className = 'ai-api-test-status';
    const modal = $('#aiApiModal');
    const scrim = $('#aiApiScrim');
    scrim.hidden = false;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => scrim.classList.add('is-visible'));
    document.body.classList.add('is-modal-open');
    setTimeout(() => $('#aiApiKey').focus(), 120);
  }

  function closeAiApiModal() {
    const modal = $('#aiApiModal');
    if (!modal.classList.contains('is-open')) return;
    playPaperSound('flip');
    const scrim = $('#aiApiScrim');
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    scrim.classList.remove('is-visible');
    setTimeout(() => { scrim.hidden = true; }, 320);
    document.body.classList.remove('is-modal-open');
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  function readAiApiForm() {
    return {
      baseUrl: ($('#aiApiBase').value || '').trim() || DEFAULT_AI_CONFIG.baseUrl,
      model: ($('#aiApiModel').value || '').trim() || DEFAULT_AI_CONFIG.model,
      apiKey: ($('#aiApiKey').value || '').trim(),
      enabled: $('#aiApiEnable').checked
    };
  }

  function saveAiApiConfig() {
    state.aiConfig = readAiApiForm();
    writeAiConfig(state.aiConfig);
    updateAiApiStatus();
    closeAiApiModal();
    if (state.view === 'passages') scheduleAiExpansion();
  }

  async function testAiApiConnection() {
    const status = $('#aiApiTestStatus');
    const config = readAiApiForm();
    if (!config.apiKey) {
      status.textContent = '請先填寫 API Key';
      status.className = 'ai-api-test-status is-error';
      return;
    }
    status.textContent = '正在測試…';
    status.className = 'ai-api-test-status';
    try {
      const content = await aiChat(config, [{ role: 'user', content: '只回覆 OK' }], 8);
      status.textContent = content ? `連線成功：${String(content).slice(0, 50)}` : '連線成功，但沒有回傳文字';
      status.className = 'ai-api-test-status is-ok';
    } catch (e) {
      status.textContent = `連線失敗：${e.message || e}`;
      status.className = 'ai-api-test-status is-error';
    }
  }

  /* ------------------------------------------------------------
     開卷頁
     ------------------------------------------------------------ */

  function renderReading(ch) {
    const v = volumeOfChapter(ch);
    const siblings = CHAPTERS_BY_VOLUME[ch.volume] || [ch];
    const idx = siblings.findIndex(item => item.id === ch.id);

    $('#readVolume').textContent = `${v.no} · ${v.title}${ch.part}`;
    $('#readChapter').textContent = ch.label;
    $('#readTheme').textContent = ch.theme;
    $('#pageVolume').textContent = `${v.no} · ${v.title}${ch.part}`;
    $('#pageChapter').textContent = ch.label;
    $('#pageFolio').textContent = ch.number;
    $('#passageText').textContent = ch.passage;
    $('#passageTrans').textContent = ch.passageTrans;
    $('#chapterOverview').textContent = ch.overview;
    $('#pageEntryCount').textContent = `凡 ${ch.entries.length} 条`;
    $('#pageOf').textContent = `${idx + 1} / ${siblings.length}`;
    $('#chapterStepLabel').textContent = `${idx + 1} / ${siblings.length}`;
    $('#prevChapter').disabled = idx <= 0;
    $('#nextChapter').disabled = idx >= siblings.length - 1;

    renderEraToc(ch);
    renderEra(ch, state.eraId);
    updateTray();
  }

  function stepChapter(delta) {
    if (!state.chapterId) return;
    const ch = chapterOf(state.chapterId);
    const siblings = CHAPTERS_BY_VOLUME[ch.volume] || [];
    const idx = siblings.findIndex(item => item.id === ch.id);
    const next = siblings[idx + delta];
    if (next) navigate('chapter/' + next.id);
  }

  function renderEraToc(ch) {
    $('#eraToc').innerHTML = ERAS.map((era, i) => {
      const entries = eraEntries(ch, era.id);
      if (!entries.length) return '';
      const names = entries.slice(0, 2).map(e => e.author).join('、') + (entries.length > 2 ? ' 等' : '');
      return `
        <button class="era-row${era.id === state.eraId ? ' is-active' : ''}" type="button"
          role="tab" aria-selected="${era.id === state.eraId}" data-era="${esc(era.id)}">
          <span class="era-index">${String(i + 1).padStart(2, '0')}</span>
          <span class="era-row-name"><strong>${esc(era.name)}</strong><em>${esc(names)}</em></span>
          <span class="era-row-count"><b>${entries.length}</b> 家</span>
        </button>`;
    }).join('');
  }

  function renderEra(ch, eraId) {
    const era = ERA_BY_ID[eraId] || ERAS[0];
    const entries = eraEntries(ch, era.id);
    if (!entries.length) {
      state.eraId = ERAS.find(e => eraEntries(ch, e.id).length)?.id || era.id;
      return renderEra(ch, state.eraId);
    }
    $('#eraSeal').textContent = era.seal;
    $('#eraRange').textContent = era.range;
    $('#eraTitle').textContent = era.name;
    $('#eraDesc').textContent = era.desc;
    $('#eraCount').textContent = `${entries.length} 家注`;
    $('#eraMethodNote').textContent = `${ERA_METHOD[era.id] || '歷代詮釋'}${ch.curated ? '' : ' · 章級撮述'}`;

    $('#entryList').innerHTML = entries.map((entry, i) => renderEntryCard(ch, entry, i)).join('');
    const pageRight = $('.page-right');
    if (pageRight) pageRight.scrollTop = 0;
    $$('.era-row').forEach(row => {
      const active = row.dataset.era === era.id;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-selected', String(active));
    });
  }

  function excerptText(text, limit = 96) {
    const clean = String(text || '').replace(/\s+/g, '');
    const parts = clean.match(/[^。；！？]+[。；！？]?/g) || [clean];
    let out = '';
    for (const part of parts) {
      if (out && out.length >= 34) break;
      if (!out && out.length + part.length > limit) break;
      if (out.length + part.length > limit + 20) break;
      out += part;
    }
    out = out || clean;
    return out.length > limit ? out.slice(0, limit) + '…' : out;
  }

  function renderEntryCard(ch, entry, index) {
    const selected = state.selected.includes(entry.id);
    const isUser = Boolean(entry.isUser);
    const quoteLabel = entry.isTextSource ? '本章原文' : entry.isModernNote ? '譯注原文' : entry.isTranslation ? '英譯原文' : entry.isResearch ? '研究節錄' : entry.isThemeSource ? '對讀原文' : '注文原文';
    const quote = entry.quote
      ? `<blockquote class="entry-quote">
           <span class="entry-quote-label">${quoteLabel}</span>${esc(entry.quote)}
         </blockquote>
         ${entry.trans ? `<details class="entry-trans-details">
           <summary>${entry.isTranslation ? '中譯' : entry.transNote === '機輔待校' ? '今譯（機輔待校）' : entry.transNote || '今譯'}</summary>
           <p>${esc(entry.trans)}</p>
         </details>` : ''}`
      : `<div class="entry-noquote">
           <b>編者撮述</b>
           <span>暫無原書逐章節錄；如掌握原書文字，可點「增注」補入。</span>
         </div>`;
    return `
      <article class="entry-card${selected ? ' is-selected' : ''}${isUser ? ' is-user-entry' : ''}${entry.isSource ? ' is-source-entry' : ''}" data-entry="${esc(entry.id)}" style="--i:${index}">
        <div class="entry-head">
          <div class="entry-person">
            <div class="entry-name-line">
              <h4 class="entry-name">${esc(entry.author)}</h4>
              ${isUser ? '<span class="entry-user-badge">我的解讀</span>' : ''}
              ${entry.isTextSource ? '<span class="entry-source-badge is-text">原典</span>' : entry.isModernNote ? '<span class="entry-source-badge is-modern">譯注</span>' : entry.isResearch ? `<span class="entry-source-badge is-research">${entry.isTranslation ? '英譯' : '研究'}</span>` : ''}
              ${(entry.isSource && !entry.isModernNote && !entry.isTextSource) ? `<span class="entry-source-badge${entry.isThemeSource ? ' is-theme' : ''}">${entry.isThemeSource ? '對讀' : '原書注'}</span>` : ''}
              ${(!entry.isSource && !entry.isResearch && !isUser) ? `<span class="entry-stance">${esc(entry.stance)}</span>` : ''}
            </div>
            <p class="entry-work">${esc(entry.work)}</p>
            <p class="entry-school">${esc(entry.school)}</p>
          </div>
          <div class="entry-head-actions">
            ${isUser ? `<button class="entry-user-action" type="button" data-user-edit="${esc(entry.id)}">編輯</button>
            <button class="entry-user-action is-danger" type="button" data-user-delete="${esc(entry.id)}">刪除</button>` : ''}
            <button class="add-btn" type="button" data-add="${esc(entry.id)}" aria-pressed="${selected}">
              ${selected ? '已入箋' : '加入對讀'}
            </button>
          </div>
        </div>
        ${quote}
        ${entry.isSource && !entry.trans && !entry.isModernNote ? '<p class="entry-trans-pending">今譯待補 · 先存原注</p>' : ''}
        ${entry.summary ? `<p class="entry-summary"><b>${entry.isResearch ? '編者按' : (entry.isSource || entry.isModernNote) ? '編者概括' : '釋義'}</b> · ${esc(entry.summary)}</p>` : ''}
        <p class="entry-method"><b>方法</b> · ${esc(entry.method)}</p>
        ${(entry.isResearch || entry.isSource || entry.isModernNote) && entry.sourceRef ? `<p class="entry-ref">出處 · ${esc(entry.sourceRef)}</p>` : ''}
        <div class="entry-foot">
          <div class="entry-keywords">${entry.keywords.map(k => `<span class="keyword">${esc(k)}</span>`).join('')}</div>
        </div>
      </article>`;
  }

  function selectEra(eraId) {
    if (!state.chapterId) return;
    const ch = chapterOf(state.chapterId);
    if (!eraEntries(ch, eraId).length) return;
    playPaperSound('flip');
    state.eraId = eraId;
    renderEra(ch, eraId);
    $$('.era-row').forEach(row => {
      const active = row.dataset.era === eraId;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-selected', String(active));
    });
    // 讓右頁回到頂端，避免新朝代內容停在舊位置
    const pageRight = $('.page-right');
    if (pageRight) pageRight.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  /* ------------------------------------------------------------
     對讀箋
     ------------------------------------------------------------ */

  function selectedEntries() {
    return state.selected.map(id => ALL_ENTRIES.get(id)).filter(Boolean);
  }

  function toggleEntry(id) {
    const entry = ALL_ENTRIES.get(id);
    if (!entry) return;
    const pos = state.selected.indexOf(id);
    if (pos >= 0) {
      state.selected.splice(pos, 1);
    } else {
      if (state.selected.length >= 6) {
        toast('至多選擇六條，以對照全部六代');
        return;
      }
      state.selected.push(id);
      toast(`已加入對讀箋：${entry.author} · ${entry.work}`);
    }
    playPaperSound('tick');
    syncEntryCards();
    updateTray();
  }

  function syncEntryCards() {
    $$('.entry-card').forEach(card => {
      const selected = state.selected.includes(card.dataset.entry);
      card.classList.toggle('is-selected', selected);
      const btn = $('[data-add]', card);
      if (btn) {
        btn.setAttribute('aria-pressed', String(selected));
        btn.textContent = selected ? '已入箋' : '加入對讀';
      }
    });
  }

  function updateTray() {
    const entries = selectedEntries();
    const count = entries.length;
    $('#trayCount').textContent = `${count} / 6`;
    $('#trayToggleCount').textContent = count;
    $('#compareBtn').disabled = count < 2;
    $('#trayTip').textContent = count < 2
      ? (count === 0 ? '至少選擇 2 條解讀' : '再選 1 條，即可開始比較')
      : (count >= 2 ? '可比較共同關切、分歧軸與時代脈絡' : '');

    if (!count) {
      $('#trayList').innerHTML = `
        <div class="tray-empty" id="trayEmpty">
          <div class="tray-empty-mark" aria-hidden="true">笺</div>
          <p>自右頁揀選兩至六條<br>不同朝代的解讀</p>
          <span>加入後，可在此發起 AI 對讀</span>
        </div>`;
      return;
    }

    $('#trayList').innerHTML = entries.map((entry, i) => {
      const era = ERA_BY_ID[entry.era];
      return `
        <div class="tray-item">
          <span class="tray-num">${String(i + 1).padStart(2, '0')}</span>
          <div class="tray-item-body">
            <span class="tray-item-era">${esc(era.name)} · ${esc(ERA_METHOD[era.id])}</span>
            <div class="tray-item-author">${esc(entry.author)}</div>
            <div class="tray-item-work">${esc(entry.work)}</div>
          </div>
          <button class="tray-remove" type="button" data-remove="${esc(entry.id)}" aria-label="移除 ${esc(entry.author)}">×</button>
        </div>`;
    }).join('');
  }

  function setTrayOpen(open) {
    const tray = $('#compareTray');
    const scrim = $('#trayScrim');
    const toggle = $('#trayToggle');
    tray.classList.toggle('is-open', open);
    document.body.classList.toggle('tray-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      scrim.hidden = false;
      requestAnimationFrame(() => scrim.classList.add('is-visible'));
    } else {
      scrim.classList.remove('is-visible');
      setTimeout(() => { scrim.hidden = true; }, 320);
    }
  }

  function closeTray() {
    setTrayOpen(false);
  }

  /* ------------------------------------------------------------
     章句抽屜
     ------------------------------------------------------------ */

  function openDrawer() {
    const ch = state.chapterId ? chapterOf(state.chapterId) : null;
    if (!ch) return;
    playPaperSound('flip');
    $('#drawerTitle').textContent = ch.title;
    $('#drawerPassage').textContent = ch.passage;
    $('#drawerTrans').textContent = ch.passageTrans;
    $('#drawerOverview').textContent = ch.overview;
    $('#passageScrim').hidden = false;
    requestAnimationFrame(() => $('#passageScrim').classList.add('is-visible'));
    $('#passageDrawer').classList.add('is-open');
    $('#passageDrawer').setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-modal-open');
  }

  function closeDrawer() {
    const drawer = $('#passageDrawer');
    const scrim = $('#passageScrim');
    if (!drawer.classList.contains('is-open') && scrim.hidden) return;
    playPaperSound('flip');
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    scrim.classList.remove('is-visible');
    setTimeout(() => { scrim.hidden = true; }, 320);
    if (!$('#aiModal').classList.contains('is-open') && !$('#aboutModal').classList.contains('is-open')) {
      document.body.classList.remove('is-modal-open');
    }
  }

  /* ------------------------------------------------------------
     凡例
     ------------------------------------------------------------ */

  function openAbout() {
    playPaperSound('page');
    lastFocused = document.activeElement;
    const modal = $('#aboutModal');
    const scrim = $('#aboutScrim');
    scrim.hidden = false;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => scrim.classList.add('is-visible'));
    document.body.classList.add('is-modal-open');
    setTimeout(() => $('#aboutClose').focus(), 120);
  }

  function closeAbout() {
    playPaperSound('flip');
    const modal = $('#aboutModal');
    const scrim = $('#aboutScrim');
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    scrim.classList.remove('is-visible');
    setTimeout(() => { scrim.hidden = true; }, 320);
    document.body.classList.remove('is-modal-open');
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  /* ------------------------------------------------------------
     我的解讀（只存本機）
     ------------------------------------------------------------ */

  function ensureUserEraOptions() {
    const select = $('#userEra');
    if (select.children.length) return;
    select.innerHTML = ERAS.map(era => `<option value="${esc(era.id)}">${esc(era.name)}</option>`).join('');
  }

  function openUserEntry(entryId = null) {
    if (!state.chapterId) return;
    ensureUserEraOptions();
    const currentChapter = chapterOf(state.chapterId);
    const entry = entryId ? USER_ENTRY_MAP.get(entryId) : null;
    const chapter = entry ? chapterOf(entry.chapterId) : currentChapter;
    if (!chapter) return;
    const volume = volumeOfChapter(chapter);
    state.userEditingId = entry ? entry.id : null;
    lastFocused = document.activeElement;
    $('#userTitle').textContent = entry ? '編輯我的解讀' : '添加我的解讀';
    $('#userEntryId').value = entry ? entry.id : '';
    $('#userChapterLabel').textContent = `${volume.no} · ${volume.title} · ${chapter.label}`;
    $('#userEraLabel').textContent = entry ? `原屬：${eraName(entry.era)}` : `當前：${eraName(state.eraId)}`;
    $('#userAuthor').value = entry ? entry.author : '';
    $('#userWork').value = entry ? entry.work : '';
    $('#userSchool').value = entry ? entry.school : '';
    $('#userEra').value = entry ? entry.era : (state.eraId || ERA_ORDER[0]);
    $('#userQuote').value = entry ? entry.quote : '';
    $('#userTrans').value = entry ? entry.trans : '';
    $('#userSummary').value = entry ? entry.summary : '';
    $('#userKeywords').value = entry ? entry.keywords.join('、') : '';
    const modal = $('#userModal');
    const scrim = $('#userScrim');
    scrim.hidden = false;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => scrim.classList.add('is-visible'));
    document.body.classList.add('is-modal-open');
    setTimeout(() => $('#userAuthor').focus(), 120);
  }

  function closeUserEntry() {
    const modal = $('#userModal');
    if (!modal.classList.contains('is-open')) return;
    playPaperSound('flip');
    const scrim = $('#userScrim');
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    scrim.classList.remove('is-visible');
    setTimeout(() => { scrim.hidden = true; }, 320);
    document.body.classList.remove('is-modal-open');
    state.userEditingId = null;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  function refreshAfterUserChange(chapter, eraId) {
    rebuildDerivedData();
    if (state.view === 'library') renderLibrary();
    else if (state.view === 'shelf') renderShelf();
    if (state.chapterId) {
      const current = chapterOf(state.chapterId);
      if (current) {
        if (eraId && eraEntries(current, eraId).length) state.eraId = eraId;
        renderEra(current, state.eraId || ERA_ORDER[0]);
      }
    }
  }

  function saveUserEntry(event) {
    event.preventDefault();
    const author = $('#userAuthor').value.trim();
    const work = $('#userWork').value.trim();
    const quote = $('#userQuote').value.trim();
    if (!author || !work || !quote) {
      toast('請填寫解讀者、出處與注解原文');
      (!author ? $('#userAuthor') : !work ? $('#userWork') : $('#userQuote')).focus();
      return;
    }
    const editing = state.userEditingId ? USER_ENTRY_MAP.get(state.userEditingId) : null;
    const chapter = editing ? chapterOf(editing.chapterId) : chapterOf(state.chapterId);
    if (!chapter) return;
    const raw = {
      id: editing ? editing.id : undefined,
      chapterId: chapter.id,
      era: $('#userEra').value,
      author,
      work,
      school: $('#userSchool').value.trim(),
      stance: editing ? editing.stance : '我的解讀',
      quote,
      trans: $('#userTrans').value.trim(),
      summary: $('#userSummary').value.trim() || quote.slice(0, 80),
      method: editing ? editing.method : '使用者自注',
      keywords: $('#userKeywords').value,
      lens: editing ? editing.lens : undefined,
      createdAt: editing ? editing.createdAt : Date.now()
    };
    const normalized = normalizeUserEntry(raw, chapter);
    if (editing) {
      Object.assign(editing, normalized);
    } else {
      chapter.entries.push(normalized);
      USER_ENTRY_MAP.set(normalized.id, normalized);
    }
    persistUserEntries();
    const era = normalized.era;
    closeUserEntry();
    refreshAfterUserChange(chapter, era);
    if (state.view === 'reading') {
      const pageRight = $('.page-right');
      if (pageRight) pageRight.scrollTop = 0;
    }
    toast(editing ? '我的解讀已更新（僅本機）' : '我的解讀已加入（僅本機）');
  }

  function deleteUserEntry(id) {
    const entry = USER_ENTRY_MAP.get(id);
    if (!entry) return;
    if (!window.confirm('刪除此條本地解讀？此操作不可復原。')) return;
    const chapter = chapterOf(entry.chapterId);
    if (chapter) chapter.entries = chapter.entries.filter(item => item.id !== id);
    USER_ENTRY_MAP.delete(id);
    state.selected = state.selected.filter(item => item !== id);
    persistUserEntries();
    closeUserEntry();
    refreshAfterUserChange(chapter, state.eraId);
    syncEntryCards();
    updateTray();
    toast('已刪除我的解讀');
  }

  function closeAllOverlays() {
    if ($('#aiModal').classList.contains('is-open')) closeAI();
    if ($('#aboutModal').classList.contains('is-open')) closeAbout();
    if ($('#userModal').classList.contains('is-open')) closeUserEntry();
    if ($('#aiApiModal').classList.contains('is-open')) closeAiApiModal();
    if ($('#passageDrawer').classList.contains('is-open')) closeDrawer();
    closeTray();
  }

  /* ------------------------------------------------------------
     AI 對讀：資料分析
     ------------------------------------------------------------ */

  function analyze(entries, focus) {
    const ch = entries[0]?.chapter || (state.chapterId ? chapterOf(state.chapterId) : null);
    const sorted = [...entries].sort((a, b) => ERA_ORDER.indexOf(a.era) - ERA_ORDER.indexOf(b.era));
    const eraIds = [...new Set(sorted.map(e => e.era))];

    const dimStats = DIMS.map(dim => {
      const pairs = sorted.map(entry => ({ entry, value: entry.lens[dim.key] }))
        .sort((a, b) => b.value - a.value);
      return {
        key: dim.key,
        name: dim.name,
        short: dim.short,
        desc: dim.desc,
        high: pairs[0]?.value ?? 0,
        low: pairs[pairs.length - 1]?.value ?? 0,
        highEntry: pairs[0]?.entry,
        lowEntry: pairs[pairs.length - 1]?.entry,
        spread: (pairs[0]?.value ?? 0) - (pairs[pairs.length - 1]?.value ?? 0),
        avg: pairs.reduce((sum, p) => sum + p.value, 0) / Math.max(pairs.length, 1)
      };
    });

    const topDims = [...dimStats].sort((a, b) => b.spread - a.spread);
    const focusStat = focus === 'general' ? topDims[0] : dimStats.find(d => d.key === focus);
    const orderedDims = focus === 'general'
      ? topDims
      : [focusStat, ...topDims.filter(d => d.key !== focusStat.key)];

    const top = focusStat;
    const high = top.highEntry;
    const low = top.lowEntry;
    const spread = top.spread;

    const keywordCount = new Map();
    sorted.forEach(entry => entry.keywords.forEach(k => keywordCount.set(k, (keywordCount.get(k) || 0) + 1)));
    const common = [...keywordCount.entries()]
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k)
      .slice(0, 5);

    const closest = closestPair(sorted);
    const eras = ERA_ORDER.map(id => ({ id, name: eraName(id), entries: sorted.filter(e => e.era === id) }))
      .filter(group => group.entries.length);
    const eraNames = eras.map(g => g.name);
    const sameEra = eraIds.length === 1;
    const chapterTheme = ch ? ch.theme : '本章';

    let headline;
    let verdict;

    if (spread < 12) {
      headline = `所選注家的詮釋輪廓相當接近，最大距離僅 ${spread} 分。`;
      verdict = `真正的差別不在立場，而在措辭與例證：${high.author}的取徑是「${stripPeriod(high.method)}」，${low.author}則「${stripPeriod(low.method)}」。這種「低分歧」本身值得注意——它說明本章的解釋空間雖在，卻被共同的經典語彙收束住了。`;
    } else if (focus === 'general') {
      headline = `最大差異落在「${top.name}」：${high.author}（${top.high}）與${low.author}（${top.low}），相距 ${spread} 分。`;
      verdict = `在「${top.name}」上，${high.author}與${low.author}幾乎站在光譜兩端。${high.author}的取徑是「${stripPeriod(high.method)}」，${low.author}則「${stripPeriod(low.method)}」。這一分歧不只是個人取捨，而是${eraName(high.era)}與${eraName(low.era)}兩種問題意識在「${chapterTheme}」上的交錯。`;
      if (sameEra) {
        verdict = `在「${top.name}」上，同屬${eraName(high.era)}的${high.author}與${low.author}相距 ${spread} 分。${high.author}的取徑是「${stripPeriod(high.method)}」，${low.author}則「${stripPeriod(low.method)}」。由此可見，時代背景不能單獨決定詮釋走向，同一時代內部的學派與方法競爭同樣關鍵。`;
      }
    } else {
      headline = `以「${DIM_BY_KEY[focus].name}」為軸，${high.author}（${top.high}）與${low.author}（${top.low}）構成最強對照。`;
      verdict = `把觀察軸限定在「${DIM_BY_KEY[focus].name}」後，${high.author}最為着意，${low.author}最為節制。${high.author}的取徑是「${stripPeriod(high.method)}」，${low.author}則「${stripPeriod(low.method)}」。若回到整體輪廓，最大差異其實落在「${topDims[0].name}」；焦點不同，差異的位置也會移動。`;
    }

    const intro = `${sorted.length} 條解讀，跨 ${eraNames.length} 個時代（${eraNames.join('、')}）。${sorted.map(e => e.author).join('、')}都把「${chapterTheme}」視為真問題，但切入的入口與最後的落點並不相同。`;

    let consensusText;
    if (common.length >= 2) {
      consensusText = `所選注家在文本上共享一組問題：${common.map(k => `「${k}」`).join('、')}。這並不表示結論一致，而是說他們爭論的是同一個價值場域。`;
    } else if (common.length === 1) {
      consensusText = `所選注家只在「${common[0]}」上形成較穩定的交集；其餘關鍵詞各說各話。共同點越少，越說明本章的解釋空間足以容納彼此競爭的問題設定。`;
    } else {
      consensusText = `所選注家的關鍵詞幾乎沒有交集。這本身就是一個信號：他們並非在同一個問題上給出不同答案，而是在爭奪「什麼才算本章的真問題」。`;
    }

    let closestText = null;
    if (closest && closest.a.era !== closest.b.era && eras.length >= 3) {
      const gap = Math.abs(ERA_ORDER.indexOf(closest.a.era) - ERA_ORDER.indexOf(closest.b.era));
      closestText = `一個反直覺的細節：${closest.a.author}（${eraName(closest.a.era)}）與${closest.b.author}（${eraName(closest.b.era)}）相隔 ${gap} 個時代段，六維輪廓卻最接近（距離 ${Math.round(closest.distance)}）。可見「時代」不是決定詮釋的唯一變數，方法與學派有時比時代更能說明親緣。`;
    }

    const timeline = eras.map(group => ({
      id: group.id,
      name: group.name,
      range: ERA_BY_ID[group.id].range,
      authors: group.entries.map(e => e.author).join('、'),
      lines: group.entries.map(entry => ({
        author: entry.author,
        text: shorten(firstSentence(entry.summary), 94)
      }))
    }));

    const tableRows = sorted.map(entry => ({
      author: entry.author,
      era: eraName(entry.era),
      school: entry.school,
      work: entry.work,
      stance: entry.stance,
      core: shorten(firstSentence(entry.summary), 64),
      method: shorten(entry.method, 44),
      keywords: entry.keywords.slice(0, 3).join('、')
    }));

    const sources = [...new Set(sorted.map(e => e.work))];
    const focusLabel = FOCUS_LABEL[focus] || '綜合';

    const report = {
      chapter: ch,
      entries: sorted,
      eraNames,
      focus,
      focusLabel,
      top,
      topDims,
      orderedDims,
      common,
      headline,
      verdict,
      intro,
      consensusText,
      closestText,
      timeline,
      tableRows,
      sources,
      dimStats,
      high,
      low
    };
    report.html = renderReportHTML(report);
    report.text = renderReportText(report);
    return report;
  }

  function closestPair(entries) {
    if (entries.length < 2) return null;
    let best = null;
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const sum = DIMS.reduce((s, d) => s + Math.pow((entries[i].lens[d.key] || 0) - (entries[j].lens[d.key] || 0), 2), 0);
        const distance = Math.sqrt(sum / DIMS.length);
        if (!best || distance < best.distance) best = { a: entries[i], b: entries[j], distance };
      }
    }
    return best;
  }

  function highlightAuthors(text, entries) {
    let html = esc(text);
    const names = [...new Set(entries.map(e => e.author))].sort((a, b) => b.length - a.length);
    names.forEach(name => {
      html = html.split(esc(name)).join(`<span class="author">${esc(name)}</span>`);
    });
    return html;
  }

  function radarSVG(entries, focus) {
    const W = 360;
    const C = 180;
    const R = 118;
    const angles = DIMS.map((_, i) => -Math.PI / 2 + (i * 2 * Math.PI) / DIMS.length);
    const point = (value, i, radius = R) => {
      const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
      return [C + Math.cos(angles[i]) * r, C + Math.sin(angles[i]) * r];
    };
    const ringPoints = level => DIMS.map((_, i) => point(level, i).join(',')).join(' ');

    let svg = `<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="六維詮釋輪廓雷達圖">`;
    svg += `<g fill="none" stroke="#5b4b33" stroke-opacity=".13">`;
    [20, 40, 60, 80, 100].forEach(level => {
      svg += `<polygon points="${ringPoints(level)}" stroke-width="${level === 100 ? 1.1 : .7}"/>`;
    });
    DIMS.forEach((dim, i) => {
      const [x, y] = point(100, i);
      const emphasized = dim.key === focus ? ' stroke="#9d3b2f" stroke-opacity=".45"' : '';
      svg += `<line x1="${C}" y1="${C}" x2="${x}" y2="${y}" stroke="#5b4b33" stroke-opacity=".14"${emphasized}/>`;
    });
    svg += `</g>`;

    DIMS.forEach((dim, i) => {
      const [x, y] = point(100, i, R + 25);
      const cos = Math.cos(angles[i]);
      const anchor = Math.abs(cos) < .2 ? 'middle' : (cos > 0 ? 'start' : 'end');
      const isFocus = dim.key === focus;
      svg += `<text x="${x}" y="${y + 4}" text-anchor="${anchor}" fill="${isFocus ? '#9d3b2f' : '#6f624d'}" font-size="${isFocus ? 11 : 10}" font-family="KaiTi, STKaiti, serif" letter-spacing=".08em">${esc(dim.short)}</text>`;
    });

    entries.forEach((entry, idx) => {
      const color = RADAR_COLORS[idx % RADAR_COLORS.length];
      const coords = DIMS.map((dim, i) => point(entry.lens[dim.key] || 0, i));
      const pts = coords.map(p => p.join(',')).join(' ');
      svg += `<polygon points="${pts}" fill="${color}" fill-opacity=".075" stroke="${color}" stroke-width="1.7" stroke-linejoin="round"/>`;
      coords.forEach(([x, y]) => {
        svg += `<circle cx="${x}" cy="${y}" r="2.6" fill="${color}" stroke="#fbf6ea" stroke-width="1"/>`;
      });
    });
    svg += '</svg>';
    return svg;
  }

  function renderReportHTML(report) {
    const { entries, chapter, top, topDims, orderedDims, common } = report;

    const chips = entries.map(entry => `
      <span class="ai-chip">${esc(entry.author)} <em>${esc(eraName(entry.era))}</em></span>`).join('');

    const axisBars = topDims.slice(0, 3).map(dim => `
      <div class="ai-axis-mini-row">
        <span>${esc(dim.short)}</span>
        <span class="ai-axis-mini-track"><i style="width:${fmtInt(dim.spread)}%"></i></span>
        <b>${fmtInt(dim.spread)}</b>
      </div>`).join('');

    const divergenceCards = orderedDims.slice(0, 3).map((dim, i) => {
      const accent = RADAR_COLORS[i % RADAR_COLORS.length];
      return `
        <article class="divergence-card" style="--accent:${accent}">
          <header>
            <span>0${i + 1}</span>
            <h4>${esc(dim.name)}</h4>
            <strong>${fmtInt(dim.spread)}</strong>
          </header>
          <p class="divergence-pair">高：<b>${esc(dim.highEntry.author)}</b>（${fmtInt(dim.high)}）／低：<b>${esc(dim.lowEntry.author)}</b>（${fmtInt(dim.low)}）</p>
          <p class="divergence-text">${esc(DIM_COMMENT[dim.key] || '')}</p>
          <div class="divergence-bar"><i style="width:${fmtInt(dim.spread)}%"></i></div>
        </article>`;
    }).join('');

    const tableRows = report.tableRows.map(row => `
      <tr>
        <td>${esc(row.author)}<span class="cell-era">${esc(row.era)} · ${esc(row.stance)}</span></td>
        <td><span class="cell-era">${esc(row.school)}</span>${esc(row.work)}</td>
        <td>${esc(row.core)}</td>
        <td>${esc(row.method)}</td>
        <td class="cell-keywords">${esc(row.keywords)}</td>
      </tr>`).join('');

    const legend = entries.map((entry, i) => {
      const topTwo = [...DIMS].sort((a, b) => (entry.lens[b.key] || 0) - (entry.lens[a.key] || 0)).slice(0, 2);
      return `
        <div class="radar-legend-item">
          <span class="radar-swatch" style="background:${RADAR_COLORS[i % RADAR_COLORS.length]}"></span>
          <strong>${esc(entry.author)}</strong>
          <span>${esc(eraName(entry.era))} · ${topTwo.map(d => `${esc(d.short)} ${fmtInt(entry.lens[d.key])}`).join(' / ')}</span>
        </div>`;
    }).join('');

    const timeline = report.timeline.map(group => `
      <div class="ai-timeline-item">
        <div class="ai-timeline-era">${esc(group.name)}<span>${esc(group.range)}</span></div>
        <div class="ai-timeline-authors">${esc(group.authors)}</div>
        <div class="ai-timeline-text">
          ${group.lines.map(line => `<span class="timeline-line"><b>${esc(line.author)}</b>：${esc(line.text)}</span>`).join('')}
        </div>
      </div>`).join('');

    const sources = report.sources.map(s => `<span>${esc(s)}</span>`).join('');

    const quoteAnchor = shorten(chapter.passage, 88);

    return `
      <section class="ai-hero">
        <div class="ai-hero-main">
          <span class="ai-badge">一句話結論</span>
          <p class="ai-verdict">${highlightAuthors(report.verdict, entries)}</p>
          <p class="ai-intro">${highlightAuthors(report.intro, entries)}</p>
          <div class="ai-selected-chips">${chips}</div>
        </div>
        <div class="ai-hero-side">
          <div class="ai-axis-mini"><p class="ai-axis-mini-title">前三大差異軸</p>${axisBars}</div>
        </div>
      </section>

      <section class="ai-section">
        <header class="ai-section-head">
          <span class="ai-section-no">01</span>
          <div><h3>共同關切</h3><p>他們在爭同一個問題嗎？</p></div>
        </header>
        <div class="ai-two-col">
          <div>
            <p class="ai-prose">${esc(report.consensusText)}</p>
            <div class="ai-consensus">${(common.length ? common : [chapter.theme]).map(k => `<span>${esc(k)}</span>`).join('')}</div>
            ${report.closestText ? `<p class="ai-prose ai-closest">${highlightAuthors(report.closestText, entries)}</p>` : ''}
          </div>
          <aside class="ai-anchor">
            <span>文本錨點</span>
            <blockquote>${esc(quoteAnchor)}</blockquote>
            <p>${esc(chapter.theme)} · ${esc(chapter.source)}</p>
          </aside>
        </div>
      </section>

      <section class="ai-section">
        <header class="ai-section-head">
          <span class="ai-section-no">02</span>
          <div><h3>分歧圖譜</h3><p>差異分佈與各家坐標</p></div>
        </header>
        <div class="ai-divergence-grid">${divergenceCards}</div>
        <div class="ai-section">
          <h4 class="ai-subhead">各家坐標</h4>
          <div class="ai-table-wrap">
            <table class="ai-table">
              <thead>
                <tr><th>注家</th><th>時代 / 學派 · 出處</th><th>核心釋讀</th><th>方法</th><th>關鍵詞</th></tr>
              </thead>
              <tbody>${tableRows}</tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="ai-section">
        <header class="ai-section-head">
          <span class="ai-section-no">03</span>
          <div><h3>詮釋光譜</h3><p>六個維度上的位置</p></div>
        </header>
        <div class="ai-radar-panel">
          <div class="radar-holder">${radarSVG(entries, report.focus)}</div>
          <div>
            <div class="radar-legend">${legend}</div>
            <p class="radar-caption">六維為訓詁考據、義理天道、政治實踐、心性工夫、批判反思、現代轉譯。分數由編者依文本標記，只表示詮釋注意力的相對分配，不是學術價值的評分。</p>
          </div>
        </div>
      </section>

      <section class="ai-section">
        <header class="ai-section-head">
          <span class="ai-section-no">04</span>
          <div><h3>時代脈絡</h3><p>從先秦到現代，問題如何移動？</p></div>
        </header>
        <div class="ai-timeline">${timeline}</div>
      </section>

      <section class="ai-section">
        <header class="ai-section-head">
          <span class="ai-section-no">05</span>
          <div><h3>方法與限制</h3><p>這份比較如何生成？</p></div>
        </header>
        <div class="ai-objectivity">
          <h4>客觀性說明</h4>
          <p>本報告只使用本站所選 ${entries.length} 條的釋讀摘要、方法陳述、關鍵詞與六維標籤；由本地規則引擎生成，不聯網，也不調用外部大模型。維度分數由編者依文本標記（0–100），僅表示相對注意力，不是對注家學術價值的評分。所選條目有限，不能代表整個學派或時代；正式引用請覆核原書。</p>
          <h4 style="margin-top:12px">主要出處</h4>
          <div class="ai-sources">${sources}</div>
        </div>
      </section>`;
  }

  function renderReportText(report) {
    const lines = [];
    lines.push('孟學輯考 · AI 對讀報告');
    lines.push(`${report.chapter.title}｜${report.chapter.theme}`);
    lines.push(`比較焦點：${report.focusLabel}`);
    lines.push(`所選：${report.entries.map(e => `${e.author}（${eraName(e.era)}·${e.school}）${e.work}`).join('；')}`);
    lines.push('');
    lines.push('【一句話結論】');
    lines.push(report.verdict);
    lines.push('');
    lines.push('【共同關切】');
    lines.push(report.consensusText);
    if (report.common.length) lines.push(`共同關鍵詞：${report.common.join('、')}`);
    if (report.closestText) lines.push(report.closestText);
    lines.push('');
    lines.push('【分歧圖譜】');
    report.topDims.slice(0, 3).forEach(dim => {
      lines.push(`${dim.name}（差異 ${dim.spread}）：高 ${dim.highEntry.author}（${dim.high}）／低 ${dim.lowEntry.author}（${dim.low}）。`);
    });
    lines.push('');
    lines.push('【各家坐標】');
    report.tableRows.forEach(row => {
      lines.push(`- ${row.author}（${row.era}·${row.school}）${row.work}：${row.core} 方法：${row.method} 關鍵詞：${row.keywords}`);
    });
    lines.push('');
    lines.push('【時代脈絡】');
    report.timeline.forEach(group => {
      lines.push(`${group.name}（${group.range}）｜${group.authors}`);
      group.lines.forEach(line => lines.push(`  · ${line.author}：${line.text}`));
    });
    lines.push('');
    lines.push('【方法與限制】');
    lines.push('本報告由本站本地規則引擎生成，僅據所選條目的文本摘要、方法標籤與六維分數；不聯網，不調用外部大模型。分數為編者標記，非學術價值評分。');
    lines.push(`主要出處：${report.sources.join('；')}`);
    lines.push('');
    lines.push(`生成時間：${new Date().toLocaleString('zh-TW', { hour12: false })}`);
    return lines.join('\n');
  }

  /* ------------------------------------------------------------
     AI 對讀：開關與互動
     ------------------------------------------------------------ */

  function openAI() {
    const entries = selectedEntries();
    if (entries.length < 2) {
      toast('請先選擇至少兩條解讀');
      return;
    }
    playPaperSound('page');
    state.aiEntries = entries;
    state.focus = 'general';
    state.aiOpen = true;
    lastFocused = document.activeElement;
    closeTray();

    const ch = entries[0].chapter;
    $('#aiTitle').textContent = `${ch.title} · ${entries.length} 家對讀`;
    $('#aiBody').innerHTML = `
      <div class="ai-loading">
        <div class="ink-loader" aria-hidden="true"><span></span><span></span><span></span></div>
        <p>正在梳理注疏脈絡</p>
        <small>${entries.map(e => e.author).join(' · ')}</small>
      </div>`;
    $('#aiScrim').hidden = false;
    requestAnimationFrame(() => {
      $('#aiScrim').classList.add('is-visible');
      $('#aiModal').classList.add('is-open');
    });
    $('#aiModal').setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-modal-open');
    updateFocusButtons();

    clearTimeout(state.aiTimer);
    state.aiTimer = setTimeout(() => {
      if (!state.aiOpen) return;
      renderAI();
      setTimeout(() => $('#aiClose').focus(), 80);
    }, 820);
  }

  function updateFocusButtons() {
    $$('#focusControl button').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.focus === state.focus);
    });
  }

  function renderAI() {
    if (!state.aiEntries.length) return;
    const report = analyze(state.aiEntries, state.focus);
    state.lastReport = report;
    $('#aiBody').innerHTML = report.html;
    updateFocusButtons();
    const body = $('#aiBody');
    if (body.animate && !prefersReducedMotion()) {
      body.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
    body.scrollTop = 0;
  }

  function closeAI() {
    playPaperSound('flip');
    state.aiOpen = false;
    clearTimeout(state.aiTimer);
    const modal = $('#aiModal');
    const scrim = $('#aiScrim');
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    scrim.classList.remove('is-visible');
    setTimeout(() => { scrim.hidden = true; }, 360);
    document.body.classList.remove('is-modal-open');
    if (lastFocused && lastFocused.focus) setTimeout(() => lastFocused.focus(), 80);
  }

  async function copyReport() {
    if (!state.lastReport) return;
    const converter = converterFor(state.lang);
    const text = converter ? converter(state.lastReport.text) : state.lastReport.text;
    try {
      await navigator.clipboard.writeText(text);
      toast('比較摘要已複製');
    } catch (err) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) {
          toast('比較摘要已複製');
        } else {
          downloadText(text);
        }
      } catch (e) {
        downloadText(text);
      }
    }
  }

  function downloadText(text) {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `孟學輯考-對讀報告-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('已下載比較報告');
  }

  /* ------------------------------------------------------------
     事件綁定
     ------------------------------------------------------------ */

  function bindEvents() {
    $('#enterBtn').addEventListener('click', () => navigate('shelf'));
    $('#shelfBtn').addEventListener('click', () => navigate('shelf'));
    $('#libraryBtn').addEventListener('click', () => navigate('library'));
    $('#passageSearchBtn').addEventListener('click', () => navigate('passages'));
    $('#backToShelf').addEventListener('click', () => navigate('shelf'));
    $('#soundToggle').addEventListener('click', () => {
      state.sound = !state.sound;
      writeStoredSound(state.sound);
      updateSoundToggle();
      if (state.sound) playPaperSound('tick');
    });
    $('#langToggle').addEventListener('click', () => {
      setLanguage(state.lang === 'simp' ? 'trad' : 'simp');
    });
    $('#prevChapter').addEventListener('click', () => stepChapter(-1));
    $('#nextChapter').addEventListener('click', () => stepChapter(1));
    $('#aboutBtn').addEventListener('click', openAbout);
    $('#aboutClose').addEventListener('click', closeAbout);
    $('#aboutScrim').addEventListener('click', closeAbout);

    $('#shelfBooks').addEventListener('click', event => {
      const book = event.target.closest('[data-volume]');
      if (book) selectVolume(book.dataset.volume);
    });
    $('#closeVolumeBtn').addEventListener('click', closeVolume);
    $('#chapterPick').addEventListener('click', event => {
      const card = event.target.closest('[data-chapter]');
      if (card) navigate('chapter/' + card.dataset.chapter);
    });
    $('#chapterSearch').addEventListener('input', filterChapters);

    $('#librarySearch').addEventListener('input', event => {
      state.libraryQuery = event.target.value;
      state.libraryLimit = 24;
      renderLibrary();
    });

    $('#passageSearchInput').addEventListener('input', event => {
      state.passageQuery = event.target.value;
      state.passageLimit = 60;
      state.entrySearchLimit = 30;
      scheduleAiExpansion();
    });
    $('#passageSearchClear').addEventListener('click', () => {
      state.passageQuery = '';
      state.passageLimit = 60;
      state.entrySearchLimit = 30;
      $('#passageSearchInput').value = '';
      clearAiState();
      renderPassageSearch();
    });
    $('#passageResults').addEventListener('click', event => {
      const trigger = event.target.closest('[data-passage-chapter]');
      if (trigger) navigate('chapter/' + trigger.dataset.passageChapter);
    });
    $('#passageMore').addEventListener('click', () => {
      playPaperSound('tick');
      state.passageLimit += 60;
      renderPassageSearch();
    });
    $('#semanticToggle').addEventListener('change', event => {
      state.semanticOn = event.target.checked;
      if (!state.semanticOn) clearAiState();
      if (state.semanticOn) scheduleAiExpansion();
      else renderPassageSearch();
    });
    $('#aiApiBtn').addEventListener('click', openAiApiModal);
    $('#aiApiScrim').addEventListener('click', closeAiApiModal);
    $('#aiApiClose').addEventListener('click', closeAiApiModal);
    $('#aiApiCancel').addEventListener('click', closeAiApiModal);
    $('#aiApiForm').addEventListener('submit', event => {
      event.preventDefault();
      saveAiApiConfig();
    });
    $('#aiApiClear').addEventListener('click', () => {
      state.aiConfig = { ...DEFAULT_AI_CONFIG };
      writeAiConfig(state.aiConfig);
      clearAiState();
      updateAiApiStatus();
      closeAiApiModal();
      if (state.view === 'passages') renderPassageSearch();
    });
    $('#aiApiTest').addEventListener('click', testAiApiConnection);
    $('#semanticPanel').addEventListener('click', event => {
      const term = event.target.closest('[data-search-term]');
      if (term) {
        state.passageQuery = term.dataset.searchTerm;
        state.passageLimit = 60;
        state.entrySearchLimit = 30;
        $('#passageSearchInput').value = state.passageQuery;
        scheduleAiExpansion();
        return;
      }
      const chapter = event.target.closest('[data-search-chapter]');
      if (chapter) navigate('chapter/' + chapter.dataset.searchChapter);
    });
    $('#entrySearchResults').addEventListener('click', event => {
      const trigger = event.target.closest('[data-entry-chapter]');
      if (!trigger) return;
      state.pendingEra = trigger.dataset.entryEra || null;
      navigate('chapter/' + trigger.dataset.entryChapter);
    });
    $('#entrySearchMore').addEventListener('click', () => {
      playPaperSound('tick');
      state.entrySearchLimit += 30;
      renderPassageSearch();
    });
    $('#libraryVolume').addEventListener('change', event => {
      state.libraryVolume = event.target.value;
      state.libraryLimit = 24;
      renderLibrary();
    });
    $('#libraryAuthor').addEventListener('change', event => {
      state.libraryAuthor = event.target.value;
      state.libraryLimit = 24;
      renderLibrary();
    });
    $('#libraryEras').addEventListener('click', event => {
      const btn = event.target.closest('[data-library-era]');
      if (!btn) return;
      playPaperSound('tick');
      state.libraryEra = btn.dataset.libraryEra;
      state.libraryLimit = 24;
      renderLibrary();
    });
    $('#libraryList').addEventListener('click', event => {
      const trigger = event.target.closest('[data-lib-entry]');
      if (trigger) openLibraryEntry(trigger.dataset.libEntry);
    });
    $('#libraryMore').addEventListener('click', () => {
      playPaperSound('tick');
      state.libraryLimit += 24;
      renderLibrary();
    });
    $('#libraryClear').addEventListener('click', () => {
      playPaperSound('flip');
      resetLibraryFilters();
    });

    $('#eraToc').addEventListener('click', event => {
      const row = event.target.closest('[data-era]');
      if (row) selectEra(row.dataset.era);
    });

    $('#entryList').addEventListener('click', event => {
      const edit = event.target.closest('[data-user-edit]');
      if (edit) {
        openUserEntry(edit.dataset.userEdit);
        return;
      }
      const remove = event.target.closest('[data-user-delete]');
      if (remove) {
        deleteUserEntry(remove.dataset.userDelete);
        return;
      }
      const add = event.target.closest('[data-add]');
      if (add) {
        toggleEntry(add.dataset.add);
        return;
      }
      const card = event.target.closest('[data-entry]');
      if (card && !event.target.closest('button') && !String(window.getSelection() || '').trim()) {
        // 點擊卡片空白處也可加入；若正在選取文字則不觸發
        toggleEntry(card.dataset.entry);
      }
    });

    $('#trayList').addEventListener('click', event => {
      const remove = event.target.closest('[data-remove]');
      if (remove) {
        playPaperSound('tick');
        const id = remove.dataset.remove;
        state.selected = state.selected.filter(item => item !== id);
        syncEntryCards();
        updateTray();
      }
    });
    $('#trayClear').addEventListener('click', () => {
      if (!state.selected.length) return;
      playPaperSound('tick');
      state.selected = [];
      syncEntryCards();
      updateTray();
      toast('對讀箋已清空');
    });
    $('#compareBtn').addEventListener('click', openAI);
    $('#trayToggle').addEventListener('click', () => {
      const open = !$('#compareTray').classList.contains('is-open');
      setTrayOpen(open);
    });
    $('#trayScrim').addEventListener('click', closeTray);
    $('#trayHandle').addEventListener('click', closeTray);

    $('#passageBtn').addEventListener('click', openDrawer);
    $('#passageClose').addEventListener('click', closeDrawer);
    $('#passageScrim').addEventListener('click', closeDrawer);

    $('#myEntryBtn').addEventListener('click', () => openUserEntry());
    $('#userClose').addEventListener('click', closeUserEntry);
    $('#userCancel').addEventListener('click', closeUserEntry);
    $('#userScrim').addEventListener('click', closeUserEntry);
    $('#userForm').addEventListener('submit', saveUserEntry);

    $('#aiClose').addEventListener('click', closeAI);
    $('#aiScrim').addEventListener('click', closeAI);
    $('#aiCopy').addEventListener('click', copyReport);
    $('#aiPrint').addEventListener('click', () => window.print());
    $('#focusControl').addEventListener('click', event => {
      const btn = event.target.closest('[data-focus]');
      if (!btn) return;
      playPaperSound('tick');
      state.focus = btn.dataset.focus;
      renderAI();
    });

    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if ($('#aiModal').classList.contains('is-open')) {
        closeAI();
        return;
      }
      if ($('#aboutModal').classList.contains('is-open')) {
        closeAbout();
        return;
      }
      if ($('#aiApiModal').classList.contains('is-open')) {
        closeAiApiModal();
        return;
      }
      if ($('#passageDrawer').classList.contains('is-open')) {
        closeDrawer();
        return;
      }
      if ($('#compareTray').classList.contains('is-open')) {
        closeTray();
      }
    });

    // 視窗尺寸回到桌面寬度時，關閉行動版對讀箋抽屜
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1100) closeTray();
      updateShelfInstruction();
    });
  }

  /* ------------------------------------------------------------
     初始化
     ------------------------------------------------------------ */

  function init() {
    renderShelf();
    bindEvents();
    updateShelfInstruction();
    updateSoundToggle();
    updateAiApiStatus();
    document.body.dataset.view = 'cover';
    if (!location.hash) {
      // 保留乾淨的首次封面；不主動寫入 hash
      showCover();
    } else {
      handleRoute();
    }
    updateCrumb();
    applyInitialLanguage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
