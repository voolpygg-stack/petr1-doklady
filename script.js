/* ============================================================
   Логика сайта: поиск, фильтры, маршрутизация по #id,
   тёмная тема и версия для печати.
   Без библиотек и сборки — только браузер.
   ============================================================ */

(function () {
  'use strict';

  var REPORTS = Array.isArray(window.REPORTS) ? window.REPORTS : [];
  var BASE_TITLE = 'История России: Эпоха Петра I — Доклады';
  var THEME_KEY = 'petr1-theme';

  var root = document.documentElement;
  var dom = {
    hero: document.querySelector('.hero'),
    library: document.getElementById('libraryView'),
    libraryTitle: document.getElementById('libraryTitle'),
    search: document.getElementById('searchInput'),
    clear: document.getElementById('searchClear'),
    filters: document.getElementById('filters'),
    results: document.getElementById('resultsCount'),
    cards: document.getElementById('cards'),
    empty: document.getElementById('emptyState'),
    reset: document.getElementById('resetFilters'),
    report: document.getElementById('reportView'),
    reportTitle: document.getElementById('reportTitle'),
    reportCategory: document.getElementById('reportCategory'),
    reportDate: document.getElementById('reportDate'),
    reportSummary: document.getElementById('reportSummary'),
    reportContent: document.getElementById('reportContent'),
    reportNav: document.getElementById('reportNav'),
    print: document.getElementById('printButton'),
    theme: document.getElementById('themeToggle')
  };

  var state = {
    query: '',
    category: 'all',
    openId: null
  };

  var searchIndex = new Map();
  var libraryScroll = 0;
  var firstRoute = true;

  /* ---------- Вспомогательные функции ---------- */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function normalize(value) {
    return String(value).toLowerCase().replace(/ё/g, 'е');
  }

  function plural(count, forms) {
    var n10 = count % 10;
    var n100 = count % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
    return forms[2];
  }

  function getSearchText(report) {
    if (!searchIndex.has(report.id)) {
      var holder = document.createElement('div');
      holder.innerHTML = report.content || '';
      var plain = [
        report.title,
        report.date,
        report.category,
        report.summary,
        holder.textContent
      ].join(' ');
      searchIndex.set(report.id, normalize(plain));
    }
    return searchIndex.get(report.id);
  }

  function matchesQuery(report, query) {
    var terms = normalize(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    var haystack = getSearchText(report);
    return terms.every(function (term) {
      return haystack.indexOf(term) !== -1;
    });
  }

  function highlight(value, query) {
    var text = String(value);
    var terms = String(query).trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return escapeHtml(text);

    var pattern = terms
      .map(function (term) {
        return escapeRegExp(term.toLowerCase()).replace(/[её]/g, '[её]');
      })
      .join('|');

    var regex = new RegExp('(' + pattern + ')', 'gi');
    return text
      .split(regex)
      .map(function (part, index) {
        return index % 2 === 1
          ? '<mark>' + escapeHtml(part) + '</mark>'
          : escapeHtml(part);
      })
      .join('');
  }

  function focusElement(element) {
    if (!element || typeof element.focus !== 'function') return;
    try {
      element.focus({ preventScroll: true });
    } catch (error) {
      element.focus();
    }
  }

  /* ---------- Карточки и список ---------- */

  function cardHtml(report) {
    return (
      '<a class="card" href="#' + encodeURIComponent(report.id) + '">' +
        '<span class="card-top">' +
          '<span class="card-date">' + escapeHtml(report.date) + '</span>' +
          '<span class="tag">' + escapeHtml(report.category) + '</span>' +
        '</span>' +
        '<h3 class="card-title">' + highlight(report.title, state.query) + '</h3>' +
        '<p class="card-summary">' + highlight(report.summary, state.query) + '</p>' +
        '<span class="card-more">Читать доклад</span>' +
      '</a>'
    );
  }

  function updateResults(count) {
    var text = 'Найдено ' + count + ' ' + plural(count, ['доклад', 'доклада', 'докладов']);
    var query = state.query.trim();
    if (query) {
      text += ' по запросу «' + query + '»';
    }
    if (state.category !== 'all') {
      text += ' · ' + state.category;
    }
    dom.results.textContent = text;
  }

  function renderLibrary() {
    var matching = REPORTS.filter(function (report) {
      return matchesQuery(report, state.query);
    });

    updateFilterCounts(matching);

    var visible = state.category === 'all'
      ? matching
      : matching.filter(function (report) {
          return report.category === state.category;
        });

    dom.cards.innerHTML = visible.map(cardHtml).join('');
    dom.empty.hidden = visible.length !== 0;
    dom.clear.hidden = !state.query;
    updateResults(visible.length);
  }

  /* ---------- Фильтры ---------- */

  function buildFilters() {
    var categories = ['all'];
    REPORTS.forEach(function (report) {
      if (categories.indexOf(report.category) === -1) {
        categories.push(report.category);
      }
    });

    dom.filters.innerHTML = '';

    categories.forEach(function (category) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.category = category;
      button.setAttribute('aria-pressed', 'false');

      var label = document.createElement('span');
      label.textContent = category === 'all' ? 'Все темы' : category;

      var count = document.createElement('span');
      count.className = 'chip-count';
      count.textContent = '0';

      button.append(label, count);
      button.addEventListener('click', function () {
        state.category = category;
        renderLibrary();
      });
      dom.filters.append(button);
    });
  }

  function updateFilterCounts(matching) {
    var counts = new Map();
    matching.forEach(function (report) {
      counts.set(report.category, (counts.get(report.category) || 0) + 1);
    });

    Array.prototype.forEach.call(dom.filters.children, function (button) {
      var category = button.dataset.category;
      var count = category === 'all'
        ? matching.length
        : (counts.get(category) || 0);
      var active = category === state.category;
      var name = category === 'all' ? 'Все темы' : category;

      button.querySelector('.chip-count').textContent = String(count);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', name + ', докладов: ' + count);
    });
  }

  /* ---------- Просмотр доклада ---------- */

  function reportNavLink(report, label, isNext) {
    var link = document.createElement('a');
    link.href = '#' + encodeURIComponent(report.id);
    if (isNext) link.className = 'is-next';

    var caption = document.createElement('span');
    caption.className = 'nav-label';
    caption.textContent = label;

    var title = document.createElement('span');
    title.className = 'nav-title';
    title.textContent = report.title;

    link.append(caption, title);
    return link;
  }

  function renderReport(report) {
    dom.hero.hidden = true;
    dom.library.hidden = true;
    dom.report.hidden = false;

    dom.reportCategory.textContent = report.category;
    dom.reportDate.textContent = report.date;
    dom.reportTitle.textContent = report.title;
    dom.reportSummary.textContent = report.summary;
    dom.reportContent.innerHTML = report.content;

    var index = REPORTS.indexOf(report);
    dom.reportNav.innerHTML = '';

    var previous = REPORTS[index - 1];
    var next = REPORTS[index + 1];

    if (previous) {
      dom.reportNav.append(reportNavLink(previous, '← Предыдущий доклад', false));
    }
    if (next) {
      dom.reportNav.append(reportNavLink(next, 'Следующий доклад →', true));
    }

    document.title = report.title + ' (' + report.date + ') — Эпоха Петра I';
  }

  function showLibrary() {
    dom.hero.hidden = false;
    dom.library.hidden = false;
    dom.report.hidden = true;
    document.title = BASE_TITLE;
  }

  function route() {
    var hash = location.hash.replace(/^#/, '');
    try {
      hash = decodeURIComponent(hash);
    } catch (error) {
      hash = '';
    }

    var report = REPORTS.find(function (item) {
      return item.id === hash;
    });
    var wasOpen = state.openId !== null;
    var initial = firstRoute;
    firstRoute = false;

    if (report) {
      if (!wasOpen) libraryScroll = window.scrollY;
      state.openId = report.id;
      renderReport(report);

      if (!initial) {
        window.scrollTo(0, 0);
        focusElement(dom.reportTitle);
      }
      return;
    }

    state.openId = null;
    showLibrary();

    if (wasOpen) {
      requestAnimationFrame(function () {
        window.scrollTo(0, libraryScroll);
        focusElement(dom.libraryTitle);
      });
    }
  }

  /* ---------- Тема ---------- */

  function themeLabel(theme) {
    return theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    dom.theme.setAttribute('aria-label', themeLabel(theme));
    dom.theme.title = themeLabel(theme);
  }

  function savedTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (error) {
      return null;
    }
  }

  function initTheme() {
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

    dom.theme.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        /* приватный режим — просто не запоминаем выбор */
      }
    });

    if (window.matchMedia) {
      var media = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function (event) {
        if (!savedTheme()) applyTheme(event.matches ? 'dark' : 'light');
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onChange);
      } else if (typeof media.addListener === 'function') {
        media.addListener(onChange);
      }
    }
  }

  /* ---------- События ---------- */

  function initEvents() {
    dom.search.addEventListener('input', function () {
      state.query = dom.search.value;
      renderLibrary();
    });

    dom.search.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && state.query) {
        event.preventDefault();
        state.query = '';
        dom.search.value = '';
        renderLibrary();
      }
    });

    dom.clear.addEventListener('click', function () {
      state.query = '';
      dom.search.value = '';
      renderLibrary();
      dom.search.focus();
    });

    dom.reset.addEventListener('click', function () {
      state.query = '';
      state.category = 'all';
      dom.search.value = '';
      renderLibrary();
      dom.search.focus();
    });

    dom.print.addEventListener('click', function () {
      window.print();
    });

    window.addEventListener('hashchange', route);
  }

  /* ---------- Запуск ---------- */

  function init() {
    dom.libraryTitle.tabIndex = -1;
    buildFilters();
    renderLibrary();
    initTheme();
    initEvents();

    if (!REPORTS.length) {
      dom.results.textContent = 'В базе пока нет докладов.';
    }

    route();
    if (location.hash && !state.openId) {
      // Неизвестная ссылка — показываем список, но оставляем адрес как есть.
      focusElement(dom.libraryTitle);
    }
  }

  init();
})();
