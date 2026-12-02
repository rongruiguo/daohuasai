/* ============================================================================
 * home.js —— 首页渲染逻辑
 * ----------------------------------------------------------------------------
 * 只做三件事：
 *   1. 填右侧三张叠放的画作
 *   2. 填顶部统计数字
 *   3. 渲染精选作品卡片 + 分类入口
 * 数据全部来自 data.js，改数据这里不用动。
 * ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

  /* ---------- 1. 首屏叠放画作：取精选作品的前三件 ---------- */
  const gallery = document.getElementById('heroGallery');
  if (gallery) {
    const picks = KNIFE_WORKS.filter(function (w) { return w.featured; }).slice(0, 3);
    gallery.innerHTML = picks.map(function (work) {
      return (
        '<div class="hero-card">' +
          '<img src="' + CoverPainter.getImage(work, { width: 480, height: 600 }) +
          '" alt="' + escapeHtml(work.title) + '" />' +
        '</div>'
      );
    }).join('');
  }

  /* ---------- 2. 统计数字 ---------- */
  const stats = getArchiveStats();
  const setNum = function (id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  setNum('statTotal', stats.total);
  setNum('statCats', stats.categories);
  setNum('statYears', stats.yearFrom + '–' + stats.yearTo);
  setNum('statTech', stats.techniques);

  /* ---------- 3. 精选作品卡片 ---------- */
  const grid = document.getElementById('featuredGrid');
  if (grid) {
    const featured = KNIFE_WORKS.filter(function (w) { return w.featured; }).slice(0, 6);
    grid.innerHTML = featured.map(function (work) {
      return (
        '<a class="work-card" href="detail.html?id=' + encodeURIComponent(work.id) + '">' +
          '<div class="work-cover">' +
            '<img src="' + CoverPainter.getImage(work, { width: 640, height: 800 }) +
            '" alt="' + escapeHtml(work.title) + '" loading="lazy" />' +
            '<span class="cover-cat">' + escapeHtml(work.category) + '</span>' +
          '</div>' +
          '<div class="work-body">' +
            '<div class="work-title">' +
              '<span class="t">' + escapeHtml(work.title) + '</span>' +
              '<span class="work-year">' + escapeHtml(work.year) + '</span>' +
            '</div>' +
            '<div class="work-meta">' + escapeHtml(work.author) + ' · ' +
              escapeHtml(work.material) + ' · ' + escapeHtml(work.size) + '</div>' +
            '<div class="work-tags">' +
              work.tags.slice(0, 3).map(function (t) {
                return '<span class="tag">' + escapeHtml(t) + '</span>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</a>'
      );
    }).join('');
  }

  /* ---------- 4. 分类入口卡片（带各分类作品数量） ---------- */
  const catGrid = document.getElementById('categoryGrid');
  if (catGrid) {
    catGrid.innerHTML = KNIFE_CATEGORIES.map(function (cat) {
      const count = KNIFE_WORKS.filter(function (w) { return w.category === cat.key; }).length;
      return (
        '<a class="category-card" href="works.html?category=' + encodeURIComponent(cat.key) + '">' +
          '<span class="category-name">' + escapeHtml(cat.key) + '</span>' +
          '<span class="category-desc">' + escapeHtml(cat.desc) + '</span>' +
          '<span class="category-count">' + count + ' 件</span>' +
        '</a>'
      );
    }).join('');
  }
});
