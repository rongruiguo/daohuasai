/* ============================================================================
 * detail.js —— 作品详情页
 * ----------------------------------------------------------------------------
 * 流程：从地址栏拿 id → 在 KNIFE_WORKS 里查 → 找不到就给空状态 →
 *       找到就填图、填表、填要点、挂上灯箱、生成上下篇与同题材推荐。
 * ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

  const workId = getQuery('id');
  const work = KNIFE_WORKS.find(function (w) { return w.id === workId; });
  const index = KNIFE_WORKS.findIndex(function (w) { return w.id === workId; });

  /* ---------- 1. 找不到作品：整页替换成提示，不留空白结构 ---------- */
  if (!work) {
    const layout = document.getElementById('detailLayout');
    layout.style.display = 'none';
    document.getElementById('detailNav').style.display = 'none';
    document.getElementById('relatedGrid').innerHTML = '';
    document.querySelector('.related .section-head').style.display = 'none';

    const box = document.createElement('div');
    box.className = 'empty';
    box.innerHTML =
      '<div class="empty-char">失</div>' +
      '<p>没有找到编号为「' + escapeHtml(workId || '（空）') + '」的作品，可能链接不完整。</p>' +
      '<a class="btn-ghost" href="works.html">返回作品库</a>';
    layout.parentNode.insertBefore(box, layout);
    document.getElementById('crumbCurrent').textContent = '未找到作品';
    document.title = '未找到作品 | 刀画数字档案';
    return;
  }

  /* ---------- 2. 基本信息 ---------- */
  document.title = work.title + ' | 刀画数字档案';
  document.getElementById('crumbCurrent').textContent = work.title;
  document.getElementById('dCategory').textContent = work.category + ' · ' + work.year;
  document.getElementById('dTitle').textContent = work.title;
  document.getElementById('dSub').textContent =
    work.author + ' · ' + work.year + ' 年 · ' + work.size;

  /* ---------- 3. 大图 + 灯箱 ---------- */
  const img = document.getElementById('bigImage');
  const imageSrc = CoverPainter.getImage(work, { width: 1000, height: 1250 });
  img.src = imageSrc;
  img.alt = work.title + '——' + work.category + '题材刀画作品';

  img.addEventListener('click', function () {
    // 单张图也走灯箱组件，交互统一，放大后可以按 Esc 关掉
    Lightbox.open([{ src: imageSrc, caption: work.title + ' · ' + work.size }], 0);
  });

  // 占位图会明确提示，方便答辩时说明"这是示例图"
  if (!work.image) {
    document.getElementById('imageTip').textContent = '当前为示例占位图，替换真实图片见 README';
  }

  /* ---------- 4. 档案信息表 ---------- */
  const rows = [
    ['作者', work.author],
    ['年代', work.year + ' 年'],
    ['尺寸', work.size],
    ['材质', work.material],
    ['技法', work.technique.join('、')],
    ['来源', work.source],
    ['保存状况', work.condition]
  ];
  document.getElementById('metaTable').innerHTML = rows.map(function (row) {
    return '<tr><th scope="row">' + row[0] + '</th><td>' + escapeHtml(row[1]) + '</td></tr>';
  }).join('');

  /* ---------- 5. 简述 / 技法要点 / 关键词 ---------- */
  document.getElementById('dDesc').textContent = work.description;

  document.getElementById('dHighlights').innerHTML = work.highlights.map(function (item) {
    return '<li>' + escapeHtml(item) + '</li>';
  }).join('');

  document.getElementById('dTags').innerHTML = work.tags.map(function (t) {
    // 标签点了就跳去作品库搜索这个词，是"检索入口"而不只是装饰
    return '<a class="tag" href="works.html?q=' + encodeURIComponent(t) + '">' + escapeHtml(t) + '</a>';
  }).join('') +
  work.technique.map(function (t) {
    return '<a class="tag" href="works.html?q=' + encodeURIComponent(t) + '">' +
           escapeHtml(t) + '</a>';
  }).join('');

  /* ---------- 6. 上一件 / 下一件 ---------- */
  const nav = document.getElementById('detailNav');
  const prev = index > 0 ? KNIFE_WORKS[index - 1] : null;
  const next = index < KNIFE_WORKS.length - 1 ? KNIFE_WORKS[index + 1] : null;

  function navItem(work, dirLabel, dirClass) {
    if (!work) {
      return '<div class="detail-nav-item">' +
             '<span class="dir">' + dirLabel + '</span><span class="name">没有了</span></div>';
    }
    return '<a class="' + dirClass + '" href="detail.html?id=' + encodeURIComponent(work.id) + '">' +
           '<span class="dir">' + dirLabel + '</span>' +
           '<span class="name">' + escapeHtml(work.title) + '</span></a>';
  }
  nav.innerHTML = navItem(prev, '← 上一件', 'prev') + navItem(next, '下一件 →', 'next');

  /* ---------- 7. 同题材推荐：排除自己，最多三件 ---------- */
  const related = KNIFE_WORKS
    .filter(function (w) { return w.category === work.category && w.id !== work.id; })
    .slice(0, 3);

  const relatedGrid = document.getElementById('relatedGrid');
  if (!related.length) {
    document.querySelector('.related .section-head').style.display = 'none';
    relatedGrid.style.display = 'none';
  } else {
    relatedGrid.innerHTML = related.map(function (item) {
      return (
        '<a class="work-card" href="detail.html?id=' + encodeURIComponent(item.id) + '">' +
          '<div class="work-cover">' +
            '<img src="' + CoverPainter.getImage(item, { width: 640, height: 800 }) +
            '" alt="' + escapeHtml(item.title) + '" loading="lazy" />' +
            '<span class="cover-cat">' + escapeHtml(item.category) + '</span>' +
          '</div>' +
          '<div class="work-body">' +
            '<div class="work-title">' +
              '<span class="t">' + escapeHtml(item.title) + '</span>' +
              '<span class="work-year">' + escapeHtml(item.year) + '</span>' +
            '</div>' +
            '<div class="work-meta">' + escapeHtml(item.author) + ' · ' + escapeHtml(item.size) + '</div>' +
          '</div>' +
        '</a>'
      );
    }).join('');
  }
});
