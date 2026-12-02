/* ============================================================================
 * common.js —— 全站公共逻辑
 * ----------------------------------------------------------------------------
 * 里面放了四块东西，四个页面都会引用：
 *   1. 小工具函数（取地址栏参数、转义 HTML、关键词高亮）
 *   2. 占位图生成器（没有真实图片时，用 SVG 现场画一张"刀画感"的图）
 *   3. 图片预览（灯箱）组件
 *   4. 检索函数（关键词搜索 + 分类筛选，作品列表页和 AI 问答共用）
 *
 * 【说明】占位图是纯前端用 SVG 拼出来的示意图，不是真实刀画作品，
 *        只为了让课程演示时页面不空。换真实图片的方法见 README。
 * ========================================================================== */

/* ===== 1. 小工具函数 ===== */

/** 读取地址栏参数，例如 detail.html?id=kn-01 → getQuery('id') = 'kn-01' */
function getQuery(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name) || '';
}

/** 转义 HTML：任何用户输入/数据拼进 innerHTML 前都要过一遍，防止 XSS 和串版 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 关键词高亮：把命中搜索词的片段包成 <mark>
 * 注意：先转义再替换，避免关键词里带尖括号时把页面撑坏
 */
function highlightKeyword(text, keyword) {
  const safe = escapeHtml(text);
  if (!keyword) return safe;
  // 关键词里的正则元字符要转义，否则用户输入 "(" 会直接报错
  const escapedKey = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safe.replace(new RegExp(escapedKey, 'gi'), function (m) {
    return '<mark>' + m + '</mark>';
  });
}

/* ===== 2. 占位图生成器 ===== */

const CoverPainter = (function () {
  /** 字符串 → 32 位哈希，保证同一件作品每次生成的图都一样（不会每次刷新都变） */
  function hashCode(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /** 线性同余随机数：给同一个种子就能得到同一串随机值 */
  function seededRandom(seed) {
    let s = seed || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /** 生成一段山峦轮廓路径（贝塞尔波浪），用来铺画面层次 */
  function mountainPath(width, height, baseY, amp, rand) {
    const steps = 4;
    const span = width + 120;
    let d = 'M -60 ' + Math.round(baseY + rand() * amp);
    for (let i = 1; i <= steps; i++) {
      const x = Math.round(-60 + span * i / steps);
      const y = Math.round(baseY + (rand() - 0.5) * amp * 1.6);
      const cx = Math.round(x - span / steps / 2);
      const cy = Math.round(y + (rand() - 0.5) * amp);
      d += ' Q ' + cx + ' ' + cy + ' ' + x + ' ' + y;
    }
    d += ' L ' + (width + 60) + ' ' + (height + 60) + ' L -60 ' + (height + 60) + ' Z';
    return d;
  }

  /** 生成"刀痕"：一条略带弧度的短线，模拟刮刀走过画布的效果 */
  function knifeStroke(width, height, rand) {
    const x1 = Math.round(rand() * width);
    const y1 = Math.round(rand() * height * 0.9);
    const len = Math.round(70 + rand() * 220);
    const tilt = (rand() - 0.5) * 40;
    const x2 = Math.min(width + 20, x1 + len);
    const y2 = y1 + tilt;
    const cxp = Math.round((x1 + x2) / 2);
    const cyp = Math.round((y1 + y2) / 2 - 10 - rand() * 14);
    return 'M ' + x1 + ' ' + y1 + ' Q ' + cxp + ' ' + cyp + ' ' + x2 + ' ' + y2;
  }

  /**
   * 主函数：根据一件作品的数据画一张占位图，返回可直接放进 img.src 的 dataURL
   * @param {Object} work 作品对象（至少要有 id / title / palette）
   * @param {Object} opt  { width, height, showText }
   */
  function build(work, opt) {
    const o = opt || {};
    const w = o.width || 800;
    const h = o.height || 1000;
    const showText = o.showText !== false;
    const pal = work.palette || ['#3b4640', '#e8e2d4', '#8c9490'];
    const rand = seededRandom(hashCode(work.id || work.title || 'knife'));

    let svg = '';
    svg += '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
           '" viewBox="0 0 ' + w + ' ' + h + '">';

    /* --- 渐变定义 --- */
    svg += '<defs>';
    svg += '<linearGradient id="bg" x1="0" y1="0" x2="0.45" y2="1">' +
           '<stop offset="0" stop-color="' + pal[0] + '"/>' +
           '<stop offset="0.55" stop-color="' + pal[2] + '"/>' +
           '<stop offset="1" stop-color="' + pal[1] + '"/></linearGradient>';
    svg += '<radialGradient id="glow" cx="68%" cy="16%" r="62%">' +
           '<stop offset="0" stop-color="#ffffff" stop-opacity="0.42"/>' +
           '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>';
    svg += '<linearGradient id="veil" x1="0" y1="0" x2="0" y2="1">' +
           '<stop offset="0" stop-color="#000000" stop-opacity="0.18"/>' +
           '<stop offset="0.4" stop-color="#000000" stop-opacity="0"/>' +
           '<stop offset="1" stop-color="#000000" stop-opacity="0.26"/></linearGradient>';
    svg += '</defs>';

    /* --- 底色 --- */
    svg += '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>';

    /* --- 三层山峦：越近越暗、越实 --- */
    const bases = [h * 0.52, h * 0.66, h * 0.80];
    const amps = [h * 0.10, h * 0.09, h * 0.07];
    const opac = [0.10, 0.16, 0.26];
    for (let i = 0; i < 3; i++) {
      svg += '<path d="' + mountainPath(w, h, bases[i], amps[i], rand) +
             '" fill="' + pal[0] + '" opacity="' + opac[i] + '"/>';
    }

    /* --- 刀痕：亮痕与暗痕交错，是"刀画"最直观的视觉特征 --- */
    for (let i = 0; i < 9; i++) {
      const bright = i % 3 !== 0;
      svg += '<path d="' + knifeStroke(w, h, rand) + '" fill="none" stroke="' +
             (bright ? '#ffffff' : '#000000') + '" stroke-opacity="' +
             (bright ? 0.22 + rand() * 0.18 : 0.12 + rand() * 0.1) +
             '" stroke-width="' + (1 + Math.round(rand() * 3)) + '" stroke-linecap="round"/>';
    }

    /* --- 雪景题材额外撒一些霜点，让分类一眼能看出来 --- */
    if (work.category === '雪景') {
      for (let i = 0; i < 26; i++) {
        const cx = Math.round(rand() * w);
        const cy = Math.round(rand() * h * 0.85);
        const r = 1 + rand() * 3.4;
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r.toFixed(1) +
               '" fill="#ffffff" opacity="' + (0.25 + rand() * 0.4).toFixed(2) + '"/>';
      }
    }

    /* --- 顶部光晕 + 四周压暗，增加"画框"感 --- */
    svg += '<rect width="' + w + '" height="' + h + '" fill="url(#glow)"/>';
    svg += '<rect width="' + w + '" height="' + h + '" fill="url(#veil)"/>';
    svg += '<rect x="14" y="14" width="' + (w - 28) + '" height="' + (h - 28) +
           '" fill="none" stroke="#ffffff" stroke-opacity="0.22"/>';

    /* --- 右下角竖排画名（模仿传统题款） --- */
    if (showText) {
      const chars = String(work.title || '').split('');
      const fontSize = Math.round(w * 0.055);
      const step = fontSize * 1.3;
      const startY = h * 0.16;
      const x = w - fontSize * 1.9;
      let textSvg = '';
      chars.forEach(function (ch, i) {
        textSvg += '<text x="' + x + '" y="' + (startY + step * i) +
                   '" font-size="' + fontSize + '" font-family="Songti SC, SimSun, serif"' +
                   ' fill="#ffffff" fill-opacity="0.92" text-anchor="middle">' +
                   escapeXml(ch) + '</text>';
      });
      svg += textSvg;

      /* 印章：红底白字，位置在题款下方 */
      const sealY = startY + step * chars.length + fontSize * 0.4;
      const sealSize = Math.round(fontSize * 1.15);
      svg += '<rect x="' + (x - sealSize / 2) + '" y="' + sealY + '" width="' + sealSize +
             '" height="' + sealSize + '" fill="#9c2f22" rx="2"/>';
      svg += '<text x="' + x + '" y="' + (sealY + sealSize * 0.74) +
             '" font-size="' + Math.round(sealSize * 0.56) +
             '" font-family="Songti SC, SimSun, serif" fill="#f8f2e6" text-anchor="middle">刀</text>';
    }

    /* --- 左下角标注：提醒这是占位图，方便答辩时说明 --- */
    svg += '<text x="34" y="' + (h - 30) + '" font-size="' + Math.round(w * 0.02) +
           '" font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="#ffffff" fill-opacity="0.5">' +
           '示例图 · 待替换</text>';

    svg += '</svg>';

    // encodeURIComponent 才能容纳中文，直接 btoa 会报错
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /** 对外方法：优先用作品自带的 image 字段，没有才画占位图 */
  function getImage(work, opt) {
    if (work.image) return work.image;
    return build(work, opt);
  }

  return { build: build, getImage: getImage };
})();

/* ===== 3. 图片预览（灯箱） ===== */

const Lightbox = (function () {
  let el = null;          // 灯箱根节点
  let items = [];         // 当前可切换的图片列表 [{src, caption}]
  let index = 0;

  /** 第一次调用时才创建 DOM，避免每个页面都写一遍结构 */
  function ensure() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'lightbox';
    el.innerHTML =
      '<button class="lb-close" type="button" aria-label="关闭预览">×</button>' +
      '<button class="lb-arrow prev" type="button" aria-label="上一张">‹</button>' +
      '<img alt="作品预览" />' +
      '<button class="lb-arrow next" type="button" aria-label="下一张">›</button>' +
      '<div class="lb-caption"></div>';
    document.body.appendChild(el);

    // 点遮罩空白处关闭；点心内容本身不关
    el.addEventListener('click', function (e) {
      if (e.target === el) close();
    });
    el.querySelector('.lb-close').addEventListener('click', close);
    el.querySelector('.lb-arrow.prev').addEventListener('click', function (e) {
      e.stopPropagation();
      step(-1);
    });
    el.querySelector('.lb-arrow.next').addEventListener('click', function (e) {
      e.stopPropagation();
      step(1);
    });

    // 键盘：Esc 关闭，左右方向键切换
    document.addEventListener('keydown', function (e) {
      if (!el.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });

    return el;
  }

  function paint() {
    const item = items[index] || { src: '', caption: '' };
    el.querySelector('img').src = item.src;
    el.querySelector('.lb-caption').textContent = item.caption || '';
    const multiple = items.length > 1;
    el.querySelector('.lb-arrow.prev').style.display = multiple ? 'grid' : 'none';
    el.querySelector('.lb-arrow.next').style.display = multiple ? 'grid' : 'none';
  }

  function step(delta) {
    if (items.length <= 1) return;
    index = (index + delta + items.length) % items.length;
    paint();
  }

  /**
   * 打开预览
   * @param {Array|String} list 单个图片地址，或 [{src, caption}] 数组
   * @param {Number} startIndex 从第几张开始
   */
  function open(list, startIndex) {
    ensure();
    items = typeof list === 'string' ? [{ src: list, caption: '' }] : list;
    index = startIndex || 0;
    paint();
    el.classList.add('is-open');
    document.body.style.overflow = 'hidden';   // 锁住背景滚动
  }

  function close() {
    if (!el) return;
    el.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  return { open: open, close: close };
})();

/* ===== 4. 检索函数 ===== */

/**
 * 关键词检索 + 分类筛选
 * @param {String} keyword 关键词（空字符串表示不筛）
 * @param {String} category 分类（'全部' 或空表示不筛）
 * @returns {Array} 命中的作品
 */
function filterWorks(keyword, category) {
  const kw = (keyword || '').trim().toLowerCase();
  const cat = category || '全部';

  return KNIFE_WORKS.filter(function (work) {
    // 分类条件：'全部' 直接放行
    if (cat !== '全部' && work.category !== cat) return false;
    if (!kw) return true;

    // 把作品里所有可搜的字段拼成一串，一次判断，简单但够用
    const haystack = [
      work.title, work.category, work.author, work.year,
      work.description, work.material,
      work.tags.join(' '), work.technique.join(' ')
    ].join(' ').toLowerCase();

    return haystack.indexOf(kw) !== -1;
  });
}

/**
 * 给 AI 问答做"简易检索"（没有向量库时的过渡方案）
 * 思路：把问题拆成关键词，和每件作品的文本算重合度，取分数最高的前 N 件。
 * 后续换成向量检索时，只要保持返回值结构一致即可。
 */
function retrieveWorks(question, topN) {
  const n = topN || 3;
  const q = String(question || '').toLowerCase().trim();
  if (!q) return KNIFE_WORKS.slice(0, n);

  // 中文没有空格分词，这里用 2 字滑动窗口做粗粒度切词
  const grams = [];
  for (let i = 0; i < q.length - 1; i++) {
    const g = q.slice(i, i + 2);
    if (/^[\u4e00-\u9fa5a-z0-9]{2}$/i.test(g)) grams.push(g);
  }
  // 去重，避免长问题里重复词把分数拉爆
  const uniqueGrams = grams.filter(function (g, i, arr) { return arr.indexOf(g) === i; });

  const scored = KNIFE_WORKS.map(function (work) {
    const text = [
      work.title, work.category, work.description, work.material,
      work.tags.join(' '), work.technique.join(' ')
    ].join(' ').toLowerCase();

    let score = 0;
    uniqueGrams.forEach(function (g) {
      if (text.indexOf(g) !== -1) score += 1;
    });
    // 标题/分类/标签命中给更高权重，避免被长描述稀释
    if (q.indexOf(work.title.toLowerCase()) !== -1) score += 5;
    uniqueGrams.forEach(function (g) {
      if (work.tags.join('').toLowerCase().indexOf(g) !== -1) score += 2;
    });

    return { work: work, score: score };
  });

  scored.sort(function (a, b) { return b.score - a.score; });

  // 全是 0 分说明问题没命中任何作品，就返回精选作品兜底
  if (scored[0].score === 0) {
    return KNIFE_WORKS.filter(function (w) { return w.featured; }).slice(0, n);
  }
  return scored.slice(0, n).map(function (item) { return item.work; });
}
