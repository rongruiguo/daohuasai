/* ============================================================================
 * works.js —— 作品库列表页：分类筛选 + 关键词搜索 + 排序
 * ----------------------------------------------------------------------------
 * 状态只有三个变量（keyword / category / sort），
 * 任何一次改动都走同一个 render()，逻辑简单、不会出现"状态对不上"的问题。
 * ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

  /* ---------- 状态 ---------- */
  const state = {
    keyword: getQuery('q') || '',          // 支持从地址栏带入，例如 works.html?q=雪
    category: getQuery('category') || '全部',
    sort: 'default'
  };

  /* ---------- DOM ---------- */
  const searchInput = document.getElementById('searchInput');
  const chipGroup = document.getElementById('chipGroup');
  const sortSelect = document.getElementById('sortSelect');
  const grid = document.getElementById('worksGrid');
  const emptyState = document.getElementById('emptyState');
  const resultText = document.getElementById('resultText');
  const resetBtn = document.getElementById('resetBtn');
  const emptyReset = document.getElementById('emptyReset');

  /* ---------- 1. 渲染分类胶囊（带每类数量） ---------- */
  function renderChips() {
    const all = KNIFE_WORKS.length;
    let html = '<button class="chip' + (state.category === '全部' ? ' is-active' : '') +
               '" data-cat="全部">全部<span class="chip-count">' + all + '</span></button>';

    KNIFE_CATEGORIES.forEach(function (cat) {
      const count = KNIFE_WORKS.filter(function (w) { return w.category === cat.key; }).length;
      html += '<button class="chip' + (state.category === cat.key ? ' is-active' : '') +
              '" data-cat="' + escapeHtml(cat.key) + '">' + escapeHtml(cat.key) +
              '<span class="chip-count">' + count + '</span></button>';
    });
    chipGroup.innerHTML = html;
  }

  /* ---------- 2. 渲染作品卡片 ---------- */
  function renderGrid(list) {
    if (!list.length) {
      grid.innerHTML = '';
      emptyState.style.display = 'block';
      return;
    }
    emptyState.style.display = 'none';

    grid.innerHTML = list.map(function (work) {
      return (
        '<a class="work-card" href="detail.html?id=' + encodeURIComponent(work.id) + '">' +
          '<div class="work-cover">' +
            '<img src="' + CoverPainter.getImage(work, { width: 640, height: 800 }) +
            '" alt="' + escapeHtml(work.title) + '" loading="lazy" />' +
            '<span class="cover-cat">' + escapeHtml(work.category) + '</span>' +
          '</div>' +
          '<div class="work-body">' +
            '<div class="work-title">' +
              '<span class="t">' + highlightKeyword(work.title, state.keyword) + '</span>' +
              '<span class="work-year">' + escapeHtml(work.year) + '</span>' +
            '</div>' +
            '<div class="work-meta">' + escapeHtml(work.author) + ' · ' +
              highlightKeyword(work.material, state.keyword) + ' · ' + escapeHtml(work.size) + '</div>' +
            '<div class="work-tags">' +
              work.tags.slice(0, 3).map(function (t) {
                return '<span class="tag">' + highlightKeyword(t, state.keyword) + '</span>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</a>'
      );
    }).join('');
  }

  /* ---------- 3. 排序 ---------- */
  function sortList(list) {
    const copy = list.slice();   // 不改原数组，避免影响下一次筛选
    if (state.sort === 'year-asc') {
      copy.sort(function (a, b) { return Number(a.year) - Number(b.year); });
    } else if (state.sort === 'year-desc') {
      copy.sort(function (a, b) { return Number(b.year) - Number(a.year); });
    } else if (state.sort === 'title') {
      // localeCompare 带 'zh' 参数，中文按拼音排，不会按 Unicode 码位乱排
      copy.sort(function (a, b) { return a.title.localeCompare(b.title, 'zh'); });
    }
    return copy;
  }

  /* ---------- 4. 主渲染：所有变化都汇总到这里 ---------- */
  function render() {
    const list = sortList(filterWorks(state.keyword, state.category));

    renderChips();
    renderGrid(list);

    // 统计文案：有关键词时说明"在什么范围内搜到了几件"
    let text = '共 <strong>' + list.length + '</strong> 件作品';
    if (state.category !== '全部') text += ' · 题材「' + escapeHtml(state.category) + '」';
    if (state.keyword) text += ' · 关键词「' + escapeHtml(state.keyword) + '」';
    resultText.innerHTML = text;

    // 把当前条件写回地址栏，刷新/分享都能还原（不新增历史记录）
    const params = new URLSearchParams();
    if (state.keyword) params.set('q', state.keyword);
    if (state.category !== '全部') params.set('category', state.category);
    const qs = params.toString();
    history.replaceState(null, '', qs ? 'works.html?' + qs : 'works.html');
  }

  /* ---------- 5. 事件绑定 ---------- */

  // 搜索：150ms 防抖，避免每敲一个字就重排一次
  let timer = null;
  searchInput.addEventListener('input', function () {
    clearTimeout(timer);
    const value = searchInput.value;
    timer = setTimeout(function () {
      state.keyword = value.trim();
      render();
    }, 150);
  });

  // 回车立即搜索
  searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      clearTimeout(timer);
      state.keyword = searchInput.value.trim();
      render();
    }
    if (e.key === 'Escape') {
      searchInput.value = '';
      state.keyword = '';
      render();
    }
  });

  // 分类胶囊：事件委托，只挂一个监听器
  chipGroup.addEventListener('click', function (e) {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.category = btn.dataset.cat;
    render();
  });

  // 排序
  sortSelect.addEventListener('change', function () {
    state.sort = sortSelect.value;
    render();
  });

  // 清除筛选
  function resetAll() {
    state.keyword = '';
    state.category = '全部';
    state.sort = 'default';
    searchInput.value = '';
    sortSelect.value = 'default';
    render();
  }
  resetBtn.addEventListener('click', resetAll);
  emptyReset.addEventListener('click', resetAll);

  /* ---------- 6. 初始化 ---------- */
  searchInput.value = state.keyword;
  render();
});
