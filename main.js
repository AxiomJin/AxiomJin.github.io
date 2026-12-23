(() => {
  'use strict';

  const data = window.HOMEPAGE_DATA || {};
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const root = document.documentElement;
  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch {} },
  };
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icon = (name, size = 16) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`); svg.append(use); return svg;
  };
  const safeUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, location.href);
      return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  };
  const setText = (selector, value) => { const node = $(selector); if (node && value) node.textContent = value; };
  const setLink = (node, url) => {
    const safe = safeUrl(url); if (!safe) return;
    node.href = safe;
    if (/^https?:/.test(safe)) { node.target = '_blank'; node.rel = 'noopener noreferrer'; }
  };

  root.classList.add('js');

  const themeButton = $('#theme-toggle');
  const applyTheme = (theme, save = false) => {
    const dark = theme === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    themeButton.setAttribute('aria-label', dark ? '切换为浅色模式' : '切换为深色模式');
    $('meta[name="theme-color"]').content = dark ? '#0a0d14' : '#f7f9fc';
    if (save) storage.set('personal-homepage-theme', dark ? 'dark' : 'light');
  };
  applyTheme(storage.get('personal-homepage-theme') || root.dataset.theme || 'light');
  themeButton.addEventListener('click', () => applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true));

  const menuButton = $('#menu-toggle');
  const menu = $('#mobile-nav');
  const header = $('.site-head');
  const setMenu = (open) => {
    header.classList.toggle('is-open', open);
    menu.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
    root.classList.toggle('sheet-open', open);
  };
  menuButton.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) { setMenu(false); menuButton.focus(); }
  });
  addEventListener('resize', () => { if (innerWidth > 1100 && !menu.hidden) setMenu(false); });
  const updateHeader = () => header.classList.toggle('scrolled', scrollY > 10);
  addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();

  setText('#chinese-name', data.name);
  const roleNode = $('.hero-role');
  const roleText = data.role || '星途弧光 InkMind 创始人 · CEO';
  if (roleNode) {
    roleNode.textContent = roleText;
    if (data.roleLink && data.roleLink.url) {
      const brandLink = make('a', 'role-link');
      setLink(brandLink, data.roleLink.url);
      brandLink.setAttribute('aria-label', `访问${data.roleLink.label || '星途弧光 InkMind'} 官网`);
      brandLink.append(icon('arrow', 13));
      roleNode.append(brandLink);
    }
  }
  setText('.hero-bio', data.bio || data.intro);
  setText('.hero-foot span:first-child', data.status || '研究 · 构建 · 分享');
  setText('#about-affiliation', data.affiliation || data.role);
  const englishName = data.englishName || 'Hongbo Jin';
  setText('#english-name', englishName);
  document.title = `${data.name || '靳宏博'} · ${englishName} — ${data.role || 'AI Researcher & Builder'}`;
  $('#year').textContent = new Date().getFullYear();

  const tags = $('#hero-tags');
  const topicIcons = new Map($$('li', tags).map((item) => [item.textContent.trim(), item]));
  const researchTopics = Array.isArray(data.researchTopics) ? data.researchTopics : [...topicIcons.keys()];
  tags.replaceChildren(...researchTopics.map((topic) => topicIcons.get(topic)?.cloneNode(true) || make('li', '', topic)));

  const photo = $('#portrait-image');
  const fallback = $('#portrait-art');
  const showPhoto = (loaded) => { photo.hidden = !loaded; fallback.hidden = loaded; };
  photo.addEventListener('load', () => showPhoto(true));
  photo.addEventListener('error', () => showPhoto(false));
  if (data.photo) {
    photo.src = data.photo;
    const avatar = $('.avatar img'); if (avatar) avatar.src = data.photo;
  }
  if (photo.complete) showPhoto(photo.naturalWidth > 0);

  const aboutParagraphs = data.about || [];
  setText('#about-lead', aboutParagraphs[0] || data.note);
  const bio = $('#about-bio');
  bio.replaceChildren(...aboutParagraphs.slice(1).map((paragraph) => make('p', '', paragraph)));
  const facts = Array.isArray(data.facts) ? [...data.facts] : [];
  const fallbackFacts = [
    { value: data.affiliation || '北京大学', label: '学习与工作' },
    { value: 'InkMind', label: '当前角色' },
    { value: 'Agentic RL', label: '研究主题' },
    { value: 'Agents & RL', label: '研究关键词' },
  ];
  const factsGrid = $('#facts-grid');
  factsGrid.replaceChildren(...fallbackFacts.map((fact, index) => {
    const source = facts[index] || fact;
    const item = make('li');
    const value = make('b', '', source.value || fact.value);
    value.append(make('span'));
    item.append(value, make('span', '', source.label || fact.label));
    return item;
  }));

  const experience = data.experience || [];
  if (experience.length) {
    const list = $('#experience-list');
    const head = make('div', 'xp-head');
    head.append(make('h3', '', '经历'), make('span', '', String(experience.length).padStart(2, '0')));
    const rows = experience.map((item) => {
      const row = make('div', 'xp-entry');
      const detail = make('div');
      const identity = make('div');
      const label = make('div');
      if (item.logo) {
        identity.className = 'xp-identity';
        const mark = make('span', 'xp-mark');
        const image = make('img');
        image.alt = ''; // The adjacent heading already names the organization.
        if (item.logoOnDark) image.dataset.onDark = item.logoOnDark;
        image.loading = 'lazy';
        image.decoding = 'async';
        image.src = item.logo;
        mark.append(image);
        identity.append(mark);
      }
      label.append(make('strong', '', item.org || item.title || ''), make('span', 'what', item.role || item.subtitle || ''));
      identity.append(label);
      detail.append(identity, make('p', 'desc', item.description || ''));
      const when = item.start ? `${item.start}${item.end ? ` — ${item.end}` : ''}` : item.period || item.type || 'NOW';
      row.append(make('span', 'when', when), detail);
      return row;
    });
    list.replaceChildren(head, ...rows);
  }

  const researchList = $('#research-list');
  const researchAreas = data.research || [];
  researchList.replaceChildren(...researchAreas.map((area, index) => {
    const article = make('article', 'pub research-card');
    const tag = make('div', 'ptag');
    tag.append(make('em', 'venue v-pre', `${String(index + 1).padStart(2, '0')} · ${area.english || area.category || 'Research'}`));
    article.append(tag, make('h3', 'ptitle', area.title), make('p', 'pdesc', area.description));
    return article;
  }));
  $('#research').hidden = researchAreas.length === 0;

  const news = data.news || [];
  const newsSection = $('#news');
  const newsList = $('#news-list');
  const newsMore = $('#news-more');
  newsSection.hidden = news.length === 0;
  newsList.replaceChildren(...news.map((item) => {
    const row = make('li', 'news-item news-row'); row.dataset.kind = 'open';
    const date = make('time', '', item.date || ''); if (item.date) date.dateTime = item.date;
    const text = make('p', '', item.text || '');
    const url = safeUrl(item.url || '');
    if (url) { text.append(' '); const link = make('a', '', '查看详情 ↗'); setLink(link, url); text.append(link); }
    row.append(date, make('span', 'news-kind', '更新'), text); return row;
  }));
  const updateNews = (expanded) => {
    $$('.news-row', newsList).forEach((row, index) => { row.hidden = !expanded && index >= 4; });
    newsMore.hidden = news.length <= 4;
    newsMore.setAttribute('aria-expanded', String(expanded));
    newsMore.replaceChildren(make('span', '', expanded ? '收起动态' : '更多动态'), make('b', '', expanded ? '' : `+${Math.max(0, news.length - 4)}`), make('i'));
  };
  updateNews(false);
  newsMore.addEventListener('click', () => updateNews(newsMore.getAttribute('aria-expanded') !== 'true'));

  const publications = data.publications || [];
  const publicationSection = $('#publications');
  const publicationList = $('#publication-list');
  publicationSection.hidden = publications.length === 0;
  setText('#publication-note', `${publications.length} 篇公开论文 · 按年份浏览`);
  $$('a[href="#publications"]').forEach((link) => { link.hidden = publications.length === 0; });
  const categoryOf = (paper) => paper.category || (paper.tags || [])[0] || paper.venue || '其他';
  const arxivOf = (paper) => /^\d{4}\.\d{4,5}(?:v\d+)?$/.test(paper.arxiv || '') ? paper.arxiv : '';
  const bibliographyFor = (paper) => {
    if (paper.bibtex) return paper.bibtex;
    const arxiv = arxivOf(paper);
    if (!paper.id || !Array.isArray(paper.authors) || (!paper.booktitle && !arxiv)) return '';
    const fields = {
      title: paper.title,
      author: paper.authors.join(' and '),
      year: paper.year,
    };
    if (paper.booktitle) {
      fields.booktitle = paper.booktitle;
      fields.publisher = 'Association for Computational Linguistics';
      if (paper.pages) fields.pages = paper.pages;
      if (paper.doi) fields.doi = paper.doi;
    } else {
      fields.eprint = arxiv.replace(/v\d+$/, '');
      fields.archivePrefix = 'arXiv';
      const version = arxiv.match(/v(\d+)$/);
      if (version) fields.note = `Version ${version[1]}`;
    }
    fields.url = paper.url;
    const lines = Object.entries(fields).map(([key, value]) => `  ${key} = {${String(value).replace(/([%&#_])/g, '\\$1')}},`);
    return `@${paper.booktitle ? 'inproceedings' : 'misc'}{${paper.id}-${paper.year},\n${lines.join('\n')}\n}`;
  };
  const renderPublications = () => {
    publicationList.replaceChildren();
    const years = [...new Set(publications.map((paper) => paper.year || 'Notes'))].sort().reverse();
    years.forEach((year) => {
      const group = make('div', 'pgroup');
      const yearNode = make('div', 'pyear', String(year));
      const list = make('div', 'plist');
      publications.filter((paper) => (paper.year || 'Notes') === year).forEach((paper, index) => {
        const paperCategory = categoryOf(paper);
        const article = make('article', 'publication pub');
        article.dataset.category = paperCategory;
        const paperId = /^[a-z][a-z0-9-]*$/i.test(paper.id || '') ? paper.id : `${year}-${index}`;
        article.id = `pub-${paperId}`;
        if (paper.figureAlt && paper.id === paperId) {
          const figure = make('a', 'pub-figure');
          const image = make('img');
          image.alt = paper.figureAlt;
          image.loading = 'lazy';
          image.decoding = 'async';
          image.src = `assets/publications/${paperId}.webp`;
          figure.href = image.src;
          figure.target = '_blank';
          figure.rel = 'noopener noreferrer';
          figure.setAttribute('aria-label', `查看大图：${paper.figureAlt}（新窗口）`);
          figure.append(image);
          article.append(figure);
          article.classList.add('has-figure');
        }
        const details = make('div', 'pub-details');
        article.append(details);
        const tag = make('p', 'ptag');
        tag.append(make('em', paper.status === 'published' ? 'venue' : 'venue v-pre', paper.venue || paperCategory));
        const title = make('h3', 'ptitle');
        const url = safeUrl(paper.url || '');
        const titleUrl = url || safeUrl(paper.pdf || '');
        const titleContent = titleUrl ? make('a') : title;
        const separator = (paper.title || '').indexOf(':');
        if (separator > 0 && separator < 30) {
          titleContent.append(make('b', '', paper.title.slice(0, separator)), document.createTextNode(paper.title.slice(separator)));
        } else titleContent.textContent = paper.title || '';
        if (titleUrl) { setLink(titleContent, titleUrl); title.append(titleContent); }
        details.append(tag, title);
        if (paper.description) details.append(make('p', 'pdesc', paper.description));
        const authorNames = Array.isArray(paper.authors) ? paper.authors : String(paper.authors || '').split(/,\s*/).filter(Boolean);
        if (authorNames.length) {
          const authors = make('p', 'authors');
          authorNames.forEach((author, authorIndex) => {
            if (authorIndex) authors.append(document.createTextNode(', '));
            authors.append(author.replace(/[*‡†]+$/u, '') === englishName ? make('b', 'me', author) : document.createTextNode(author));
          });
          details.append(authors);
        }
        if (paper.versionNote) details.append(make('p', 'pdesc', paper.versionNote));
        const actions = make('div', 'pacts');
        let abstract;
        if (paper.abstract) {
          const abstractId = `abstract-${paperId}`;
          const button = make('button', 'pact'); button.type = 'button';
          const label = make('span', '', '摘要 ');
          const mark = make('i', '', '＋'); mark.setAttribute('aria-hidden', 'true');
          button.append(label, mark);
          button.dataset.abstract = ''; button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', abstractId);
          abstract = make('div', 'pabs'); abstract.id = abstractId; abstract.hidden = true; abstract.append(make('p', '', paper.abstract));
          button.addEventListener('click', () => {
            abstract.hidden = !abstract.hidden;
            button.setAttribute('aria-expanded', String(!abstract.hidden));
            label.textContent = abstract.hidden ? '摘要 ' : '收起 ';
          });
          actions.append(button);
        }
        const bibtex = bibliographyFor(paper);
        if (bibtex) {
          const button = make('button', 'pact', 'BibTeX'); button.type = 'button'; button.dataset.bibtex = '';
          button.addEventListener('click', async () => toast(await copyText(bibtex) ? 'BibTeX 已复制' : '复制失败，请稍后重试'));
          actions.append(button);
        }
        const appendAction = (href, label) => {
          const safe = safeUrl(href || ''); if (!safe) return;
          const link = make('a', 'pact', `${label} ↗`); setLink(link, safe); actions.append(link);
        };
        if (url) appendAction(url, paper.booktitle ? 'ACL' : arxivOf(paper) ? 'arXiv' : '论文');
        const arxiv = arxivOf(paper);
        if (paper.booktitle && arxiv) appendAction(`https://arxiv.org/abs/${arxiv}`, 'arXiv');
        appendAction(paper.pdf || (arxiv ? `https://arxiv.org/pdf/${arxiv}` : ''), 'PDF');
        appendAction(paper.project, '项目');
        appendAction(paper.code, '代码');
        if (actions.childElementCount) details.append(actions);
        if (abstract) article.append(abstract);
        list.append(article);
      });
      group.append(yearNode, list); publicationList.append(group);
    });
  };
  renderPublications();

  const projectGrid = $('#project-grid');
  const projects = data.projects || [];
  const projectCard = (project, index) => {
    const featured = index === 0;
    const tags = project.tags || [];
    const link = make('a', `card ${featured ? 'feature' : 'small tint-b'} project-card`);
    setLink(link, project.url);
    const title = make('h3', '', project.title);
    const meta = make('p', 'proj-meta');
    meta.append(make('span', 'role', project.role || 'InkMind'), make('span', '', project.resourceLabel || 'Open source'));
    if (featured) {
      title.append(make('span', 'arrow', '↗'));
      const copy = make('div', 'card-copy');
      copy.append(make('p', 'tag', tags[0] || '精选项目'), title, make('p', 'lede', project.description), make('p', 'meta', tags.join(' · ')), meta, make('span', 'more', '查看项目 ↗'));
      const art = make('div', 'art art-chip');
      ['t1', 't2', 't3'].forEach((name) => art.append(make('i', `trace ${name}`)));
      const chip = make('div', 'chip'); chip.append(make('span', '', project.title), make('small', '', 'Agent Workspace'));
      art.append(chip);
      const notes = tags.length ? tags.slice(0, 3) : ['Agents', 'Tools', 'Workspace'];
      notes.forEach((tag, noteIndex) => art.append(make('b', `note n${noteIndex + 1}`, tag)));
      link.append(copy, art);
    } else {
      const top = make('div', 'card-top'); top.append(make('p', 'tag', tags[0] || '开源项目'), make('span', 'arr', '↗'));
      const art = make('div', 'art art-paper');
      const page = make('div', 'page');
      ['w70', 'w45', 'w85', 'w55', 'w70'].forEach((name) => page.append(make('span', name)));
      art.append(page, make('span', 'note-pill', 'agents'));
      link.append(top, art, title, make('p', '', project.description), make('p', 'meta', tags.join(' · ')), meta);
    }
    return link;
  };
  projectGrid.replaceChildren();
  projects.forEach((project, index) => {
    const card = projectCard(project, index);
    if (index === 0) projectGrid.append(card);
    else {
      if (index === 1) projectGrid.append(make('div', 'grid3'));
      $('.grid3', projectGrid).append(card);
    }
  });
  if (projects.length <= 2) {
    let grid = $('.grid3', projectGrid);
    if (!grid) { grid = make('div', 'grid3'); projectGrid.append(grid); }
    const researchCard = make('article', 'card small tint-c');
    const researchTop = make('div', 'card-top'); researchTop.append(make('p', 'tag', '研究关键词'));
    const rings = make('div', 'art art-rings');
    ['', '', ''].forEach(() => rings.append(make('i')));
    const floatTags = make('span', 'float-tags');
    ['Agents', 'RL', 'Embodied AI'].forEach((label, index) => floatTags.append(make('b', `f${index + 1}`, label)));
    rings.append(floatTags);
    researchCard.append(researchTop, rings, make('h3', '', 'Agents & RL'), make('p', '', (data.keywords || []).join(' · ')), make('p', 'meta', 'Research × Build'));
    grid.append(researchCard);
    const more = make('article', 'card small tint-a');
    const top = make('div', 'card-top'); top.append(make('p', 'tag', '持续构建'));
    const sheets = make('div', 'art art-sheets');
    ['code', 'learn', 'share'].forEach((label, index) => sheets.append(make('span', `s${index + 1}`, label)));
    more.append(top, sheets, make('h3', '', '研究与实践'), make('p', '', '持续探索智能体的训练与真实执行。'), make('p', 'meta', 'Research × Build'));
    grid.append(more);
  }

  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email || '') ? data.email : '';
  const links = data.links || [];
  const primaryLink = links.find((item) => /inkmind|viatum/i.test(item.label || item.name || '')) || links[0];
  const primaryUrl = primaryLink ? safeUrl(primaryLink.url) : '';
  const emailText = $('#email-text'); emailText.replaceChildren(document.createTextNode(`${email} `), make('span', '', '↗'));
  const copyEmail = $('#copy-email');
  copyEmail.dataset.copyEmail = email;
  copyEmail.hidden = !email;
  if (email) {
    emailText.removeAttribute('target'); emailText.href = `mailto:${email}`;
    emailText.replaceChildren(document.createTextNode(email), make('span', '', ' ↗'));
  } else if (primaryUrl) {
    setLink(emailText, primaryUrl);
    emailText.replaceChildren(document.createTextNode(primaryLink.label || primaryLink.name || 'InkMind'), make('span', '', ' ↗'));
  }
  setText('.contact-copy .bio', data.contactMessage);
  const elsewhere = $('.else-grid');
  elsewhere.replaceChildren();
  links.forEach((item) => {
    const url = safeUrl(item.url); if (!url) return;
    const link = make('a', 'else-item'); setLink(link, url);
    const label = item.label || item.name || 'Link';
    const text = make('span', '', label); text.append(make('em', '', item.name || url.replace(/^https?:\/\//, '').replace(/\/$/, '')));
    link.append(icon(item.icon || (label.toLowerCase().includes('github') ? 'github' : 'arrow'), 20), text, make('b', '', '↗'));
    elsewhere.append(link);
  });
  if (data.wechat) {
    const button = make('button', 'else-item'); button.type = 'button';
    button.setAttribute('aria-label', `复制微信号 ${data.wechat}`);
    const text = make('span', '', '微信'); text.append(make('em', '', data.wechat));
    button.append(icon('wechat', 20), text, make('b', '', '复制'));
    button.addEventListener('click', async () => {
      toast(await copyText(data.wechat) ? '微信号已复制' : `请手动复制微信号：${data.wechat}`);
    });
    elsewhere.append(button);
  }
  const meetingLink = make('a', 'else-item'); meetingLink.href = '#availability';
  const meetingText = make('span', '', '预约交流'); meetingText.append(make('em', '', '选择意向时间'));
  meetingLink.append(icon('calendar', 20), meetingText, make('b', '', '↗')); elsewhere.append(meetingLink);

  let toastTimer;
  const toast = (message) => {
    const node = $('#toast'); node.textContent = message; node.classList.add('is-visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('is-visible'), 2400);
  };
  const copyText = async (text) => {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch {}
    try {
      const field = make('textarea'); field.value = text; field.style.cssText = 'position:fixed;opacity:0';
      document.body.append(field); field.select(); const copied = document.execCommand('copy'); field.remove(); return copied;
    } catch { return false; }
  };
  $$('[data-copy-email]').forEach((button) => button.addEventListener('click', async () => {
    toast(await copyText(button.dataset.copyEmail) ? '邮箱已复制' : button.dataset.copyEmail);
  }));

  const likeButton = $('#appreciation');
  // Displayed count = configured base + one per elapsed interval (everyMinutes) since the anchor + the visitor's own like.
  // Time-derived (no backend), so every visitor sees the same number at the same moment.
  const likeConfig = data.appreciation || {};
  const likeBase = Number.isFinite(likeConfig.base) ? likeConfig.base : 0;
  const likeSince = Date.parse(likeConfig.since || '');
  const likeStep = (Number.isFinite(likeConfig.everyMinutes) && likeConfig.everyMinutes > 0 ? likeConfig.everyMinutes : 60) * 60000;
  const baseLikes = () => (Number.isFinite(likeSince) ? likeBase + Math.max(0, Math.floor((Date.now() - likeSince) / likeStep)) : likeBase);
  let liked = storage.get('personal-homepage-liked') === 'true';
  const renderLikes = () => {
    $('#appreciation-count').textContent = baseLikes() + (liked ? 1 : 0);
    likeButton.setAttribute('aria-pressed', String(liked));
    likeButton.classList.toggle('is-liked', liked);
    $('#appreciation-note').textContent = liked ? '谢谢你的喜欢 ♥' : '喜欢这个主页？点一下 ♥';
  };
  likeButton.addEventListener('click', () => {
    liked = !liked;
    storage.set('personal-homepage-liked', String(liked));
    renderLikes();
  });
  renderLikes();
  setInterval(renderLikes, 60000);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealItems = $$('[data-reveal]');
  root.classList.add('reveal-ready');
  revealItems.forEach((item, index) => item.classList.add('reveal', ['rv-fade', 'rv-up', 'rv-left'][index % 3]));
  if (reducedMotion || !('IntersectionObserver' in window)) revealItems.forEach((item) => item.classList.add('is-in'));
  else {
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
    }), { threshold: 0.08, rootMargin: '0px 0px 50px' });
    revealItems.forEach((item) => observer.observe(item));
  }

  if (!reducedMotion && matchMedia('(hover: hover)').matches) {
    const scene = $('#hero-scene'); const portrait = $('#portrait-tilt');
    scene.addEventListener('pointermove', (event) => {
      const rect = scene.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      portrait.style.transform = `rotateY(${x * 4}deg) rotateX(${-y * 4}deg)`;
    });
    scene.addEventListener('pointerleave', () => { portrait.style.transform = ''; });
  }

  const navLinks = $$('.head-nav a');
  addEventListener('scroll', () => {
    let current = -1;
    navLinks.forEach((link, index) => {
      const section = $(link.getAttribute('href'));
      if (section && !section.hidden && section.getBoundingClientRect().top <= innerHeight * 0.35) current = index;
    });
    navLinks.forEach((link, index) => index === current ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'));
  }, { passive: true });
})();
