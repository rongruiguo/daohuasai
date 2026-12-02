/* ============================================================================
 * chat.js —— 智能问答页
 * ----------------------------------------------------------------------------
 * 整体流程（也是答辩时最值得讲的一段）：
 *   提问 → 本地检索出最相关的 3 件档案 → 拼进 system prompt →
 *   调用 DeepSeek（流式输出）→ 渲染回答 + 列出参考档案
 *
 * 两种运行模式：
 *   A. 在线模式：填了 API Key，经 server.js 代理请求 DeepSeek
 *   B. 离线模式：没填 Key / 请求失败，用本地档案拼出一段回答，保证演示不断
 * ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

  /* ==========================================================================
   * 1. 配置管理（Key 存在浏览器 localStorage）
   * ======================================================================== */
  const CONFIG_KEY = 'knife_archive_ai_config';

  // 默认接口地址：起本地服务时走代理，直接双击 html 时只能直连（会被跨域拦截）
  function defaultEndpoint() {
    return location.protocol === 'file:'
      ? 'https://api.deepseek.com/chat/completions'
      : '/api/chat';
  }

  const DEFAULT_CONFIG = { apiKey: '', model: 'deepseek-chat', endpoint: '' };

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      return raw ? Object.assign({}, DEFAULT_CONFIG, JSON.parse(raw)) : Object.assign({}, DEFAULT_CONFIG);
    } catch (e) {
      return Object.assign({}, DEFAULT_CONFIG);
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  }

  let config = loadConfig();
  function endpoint() {
    return config.endpoint || defaultEndpoint();
  }

  /* ==========================================================================
   * 2. DOM 引用
   * ======================================================================== */
  const log = document.getElementById('chatLog');
  const bannerBox = document.getElementById('bannerBox');
  const form = document.getElementById('composerForm');
  const input = document.getElementById('questionInput');
  const sendBtn = document.getElementById('sendBtn');
  const clearBtn = document.getElementById('clearBtn');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const modeHint = document.getElementById('modeHint');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const modelSelect = document.getElementById('modelSelect');
  const endpointInput = document.getElementById('endpointInput');
  const saveConfigBtn = document.getElementById('saveConfigBtn');
  const clearConfigBtn = document.getElementById('clearConfigBtn');
  const quickQuestions = document.getElementById('quickQuestions');

  let busy = false;                 // 是否正在回答，防止连点
  let history = [];                 // 对话历史，只保留最近的若干轮
  let serverKeyReady = false;       // 服务端（Render 环境变量）是否已配置 Key
  const openingHTML = log.innerHTML; // 开场白备份，"清空对话"时还原

  /* ==========================================================================
   * 3. 界面辅助
   * ======================================================================== */

  /** 提示条：type 传 null 表示隐藏 */
  function showBanner(type, text) {
    if (!type) {
      bannerBox.innerHTML = '';
      return;
    }

    if (type === 'error') {
      // 技术错误只在控制台留痕，界面给人话
      bannerBox.innerHTML =
        '<div class="banner is-error"><span>!</span><span>' + escapeHtml(text) + '</span></div>';
    } else {
      bannerBox.innerHTML =
        '<div class="banner"><span>i</span><span>' + escapeHtml(text) + '</span></div>';
    }
  }

  /** 更新顶部状态点与文案 */
  function refreshStatus() {
    // 两种"在线"来源：浏览器里填的 Key，或平台环境变量里的 Key
    const hasKey = !!config.apiKey || serverKeyReady;
    statusDot.classList.toggle('is-offline', !hasKey);

    if (hasKey) {
      statusText.textContent = config.apiKey
        ? '已配置 DeepSeek · ' + config.model
        : '在线 · 平台已配置 Key · ' + config.model;
      modeHint.textContent = '在线模式 · 检索档案后作答';
    } else {
      statusText.textContent = '离线演示 · 本地档案检索';
      modeHint.textContent = '离线演示模式';
    }
  }

  function scrollToBottom() {
    log.scrollTop = log.scrollHeight;
  }

  /* ==========================================================================
   * 4. 极简 Markdown 渲染
   * ------------------------------------------------------------------------
   * 只支持回答里常用到的几种：**加粗**、`行内代码`、- 列表、1. 列表、# 小标题。
   * 先转义再解析，避免模型输出里的 < > 破坏页面。
   * ======================================================================== */
  function inlineFormat(text) {
    return text
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  function renderMarkdown(raw) {
    const lines = escapeHtml(raw || '').split('\n');
    let out = '';
    let listOpen = false;

    function closeList() {
      if (listOpen) { out += '</ul>'; listOpen = false; }
    }

    lines.forEach(function (line) {
      const trimmed = line.trim();

      if (!trimmed) { closeList(); return; }

      // 无序列表
      if (/^[-*·]\s+/.test(trimmed)) {
        if (!listOpen) { out += '<ul>'; listOpen = true; }
        out += '<li>' + inlineFormat(trimmed.replace(/^[-*·]\s+/, '')) + '</li>';
        return;
      }

      // 有序列表
      if (/^\d+[.、)]\s+/.test(trimmed)) {
        if (!listOpen) { out += '<ul>'; listOpen = true; }
        out += '<li>' + inlineFormat(trimmed.replace(/^\d+[.、)]\s+/, '')) + '</li>';
        return;
      }

      closeList();

      // 小标题（### 或 【】包裹的短句）
      if (/^#{1,4}\s+/.test(trimmed)) {
        out += '<p><strong>' + inlineFormat(trimmed.replace(/^#{1,4}\s+/, '')) + '</strong></p>';
        return;
      }

      out += '<p>' + inlineFormat(trimmed) + '</p>';
    });

    closeList();
    return out;
  }

  /* ==========================================================================
   * 5. 消息渲染
   * ======================================================================== */

  /** 追加一条用户消息 */
  function appendUser(text) {
    const wrap = document.createElement('div');
    wrap.className = 'msg msg-user';
    wrap.innerHTML =
      '<div class="msg-avatar">我</div>' +
      '<div class="msg-body"><div class="bubble"></div></div>';
    wrap.querySelector('.bubble').textContent = text;
    log.appendChild(wrap);
    scrollToBottom();
  }

  /** 追加一条 AI 空消息，返回可写的 bubble 节点 */
  function appendAiPlaceholder() {
    const wrap = document.createElement('div');
    wrap.className = 'msg msg-ai';
    wrap.innerHTML =
      '<div class="msg-avatar">刀</div>' +
      '<div class="msg-body">' +
        '<div class="bubble"><div class="thinking"><i></i><i></i><i></i></div></div>' +
        '<div class="refs" style="display:none;"></div>' +
      '</div>';
    log.appendChild(wrap);
    scrollToBottom();
    return { wrap: wrap, bubble: wrap.querySelector('.bubble'), refs: wrap.querySelector('.refs') };
  }

  /** 在气泡里逐步写入文本（流式 / 打字机都走这里） */
  function writeBubble(bubble, text, done) {
    bubble.innerHTML = renderMarkdown(text) + (done ? '' : '<span class="cursor"></span>');
    scrollToBottom();
  }

  /** 回答结束后补上"参考档案" */
  function appendRefs(refsEl, works) {
    if (!works || !works.length) return;
    refsEl.style.display = 'block';
    refsEl.innerHTML =
      '<span class="refs-label">参考档案</span>' +
      works.map(function (w) {
        return '<a class="ref-link" href="detail.html?id=' + encodeURIComponent(w.id) + '">' +
               '《' + escapeHtml(w.title) + '》· ' + escapeHtml(w.category) + '</a>';
      }).join('');
  }

  /* ==========================================================================
   * 6. 把档案拼成系统提示词
   * ======================================================================== */
  function formatWorkForPrompt(work) {
    return [
      '《' + work.title + '》（' + work.category + '，' + work.year + '，' + work.author + '，' +
        work.size + '，' + work.material + '）',
      '技法：' + work.technique.join('、'),
      '标签：' + work.tags.join('、'),
      '简述：' + work.description,
      '要点：' + work.highlights.join('；')
    ].join('\n');
  }

  function buildMessages(works) {
    const system =
      '你是"刀画数字档案"的讲解员，服务于一个非遗刀画的素材库项目。\n' +
      '规则：\n' +
      '1. 只依据下面提供的档案资料回答，档案里没有的细节不要编造；确实没有就直说"档案里没有记录"。\n' +
      '2. 用简体中文，语气平实，不要客套话。回答控制在 300 字以内，分点写清楚。\n' +
      '3. 提到技法时按操作顺序说（先……再……最后……），并说明为什么这样做。\n' +
      '4. 如果问题与刀画无关，礼貌说明你只负责馆内刀画档案。\n\n' +
      '【档案资料】\n' +
      works.map(function (w, i) { return (i + 1) + '. ' + formatWorkForPrompt(w); }).join('\n\n');

    // 只带最近 3 轮对话，控制 token；system 每次重建，保证引用的是最新检索结果
    const recent = history.slice(-6);
    return [{ role: 'system', content: system }].concat(recent);
  }

  /* ==========================================================================
   * 7. 调用 DeepSeek（流式）
   * ------------------------------------------------------------------------
   * 跨域说明：浏览器直接请求 api.deepseek.com 会被 CORS 拦下，
   * 所以默认走本机 server.js 的 /api/chat 代理；服务端转发不受同源策略限制。
   * ======================================================================== */
  async function callDeepSeek(messages, onDelta) {
    const url = endpoint();
    let res;

    try {
      // 只有浏览器里填了 Key 才带 Authorization；
      // 线上把 Key 放在平台环境变量时，由 server.js 自己补头，前端不接触 Key
      const headers = { 'Content-Type': 'application/json' };
      if (config.apiKey) headers['Authorization'] = 'Bearer ' + config.apiKey;

      res = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          model: config.model,
          messages: messages,
          stream: true,
          temperature: 0.6,
          max_tokens: 800
        })
      });
    } catch (e) {
      // fetch 抛 TypeError 基本就是网络不通 / 被 CORS 拦截 / 代理没启动
      throw new Error('请求没有发出去：' + e.message + '。请确认已用 node server.js 启动，并且代理端口可访问。');
    }

    if (!res.ok) {
      let detail = '';
      try { detail = await res.text(); } catch (e) { /* 忽略读取失败 */ }

      if (res.status === 401) throw new Error(config.apiKey
        ? 'API Key 无效或已过期（401）。请在右侧重新填入 Key。'
        : '服务端配置的 Key 无效（401）。请检查 Render 环境变量 DEEPSEEK_API_KEY 是否正确、是否有多余空格。');
      if (res.status === 402) throw new Error('账户余额不足（402），请到 DeepSeek 控制台充值。');
      if (res.status === 429) throw new Error('请求太频繁（429），等几秒再试。');
      if (res.status === 404) throw new Error('接口返回 404：代理没找到。请用 node server.js 启动，而不是普通静态服务器。');
      throw new Error('接口返回 ' + res.status + '：' + detail.slice(0, 120));
    }

    // 服务端没有返回流（例如某些代理做了缓冲），退化成一次性读取
    if (!res.body) {
      const data = await res.json();
      const text = data.choices && data.choices[0] && data.choices[0].message.content;
      onDelta(text || '');
      return text || '';
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let full = '';

    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;

      buffer += decoder.decode(chunk.value, { stream: true });

      // SSE 每条消息以换行分隔，这里按行处理
      const lines = buffer.split('\n');
      buffer = lines.pop();   // 最后一行可能不完整，留到下一轮

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || !line.startsWith('data:')) continue;

        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;

        try {
          const json = JSON.parse(payload);
          const delta = json.choices && json.choices[0] && json.choices[0].delta;
          // reasoner 模型会先吐 reasoning_content（思考过程），这里只取正式回答
          if (delta && delta.content) {
            full += delta.content;
            onDelta(full);
          }
        } catch (e) {
          // 单条解析失败不影响整体，跳过
        }
      }
    }

    return full;
  }

  /* ==========================================================================
   * 8. 离线作答：用真实档案字段现场拼一段回答
   * ------------------------------------------------------------------------
   * 目的不是"假装 AI"，而是在没有 Key / 断网 / 答辩电脑没网时，
   * 仍然能演示"检索 → 作答 → 溯源"的完整链路。
   * ======================================================================== */
  function localAnswer(question, works) {
    const q = question;
    const top = works[0];
    const second = works[1];

    // 对比类问题
    if (/区别|对比|不同|差异|相比|哪个好/.test(q) && second) {
      return [
        '先说结论：《' + top.title + '》偏「' + top.technique[0] + '」，《' + second.title +
          '》偏「' + second.technique[0] + '」，两件的发力点不在同一处。',
        '',
        '**《' + top.title + '》**（' + top.category + '，' + top.year + ' 年，' + top.size + '）',
        '- 技法：' + top.technique.join('、'),
        '- 关键一笔：' + top.highlights[0],
        '',
        '**《' + second.title + '》**（' + second.category + '，' + second.year + ' 年，' + second.size + '）',
        '- 技法：' + second.technique.join('、'),
        '- 关键一笔：' + second.highlights[1],
        '',
        '如果只想看懂"以刀代笔"这件事，建议先看《' + top.title + '》——它的亮部不是画上去的，是刮出来的，最能说明刀和笔的差别。'
      ].join('\n');
    }

    // 技法类问题
    if (/怎么|如何|怎样|技法|步骤|留白|刀法|刮|堆色|罩染/.test(q) && top) {
      return [
        '刀画里说的「留白」，多数时候不是留出来的，是刮出来的。以档案里的《' + top.title + '》为例，工序大致三步：',
        '',
        '1. 先厚涂：把白灰颜料堆到能立起来的厚度，这一层决定雪的"体积"。',
        '2. 再刮薄：趁颜料未干，用刮刀侧锋斜向刮过，露出画布底色，亮部就是这样出来的。',
        '3. 最后压边：用刀背在雪坡与暗部交界处压一道硬线，让转折立住。',
        '',
        '档案里记的三条要点：',
        '- ' + top.highlights[0],
        '- ' + top.highlights[1],
        '- ' + top.highlights[2],
        '',
        '同一个动作，刮的方向和力度不同，出来的就是雪坡、冰面或者水雾——' +
          '这也是刀画最吃手感的地方。'
      ].join('\n');
    }

    // 入门推荐类问题
    if (/入门|新手|推荐|先看|从哪|哪几件/.test(q)) {
      const picks = KNIFE_WORKS.filter(function (w) { return w.featured; }).slice(0, 3);
      return [
        '如果刚开始接触刀画，建议按这个顺序看：',
        '',
        '1. 《' + picks[0].title + '》（' + picks[0].category + '）：最直观地看到"刮"出来的亮部，先建立"刀不是笔"的概念。',
        '2. 《' + picks[1].title + '》（' + picks[1].category + '）：看刀痕的方向感，同一幅画里所有刀口都朝一个势走。',
        '3. 《' + picks[2].title + '》（' + picks[2].category + '）：看刀和色的配合，颜色是堆上去的，不是调出来的。',
        '',
        '看完这三件，再回头看任意一件作品，基本能判断作者在哪一步偷了懒。'
      ].join('\n');
    }

    // 默认：围绕检索到的作品作介绍
    return [
      '你问的「' + q.slice(0, 24) + '」，档案里能对上的是这几件：',
      '',
      works.map(function (w) {
        return '- **《' + w.title + '》**（' + w.category + '，' + w.year + ' 年）：' +
          w.description.slice(0, 42) + '…';
      }).join('\n'),
      '',
      '这几件共同的技术点是「' + top.technique.join('、') + '」。想看哪一件的完整档案，' +
        '直接点下面的参考档案，或者告诉我作品名，我再展开讲。'
    ].join('\n');
  }

  /** 打字机效果：模拟流式输出，让离线模式的观感一致 */
  function typewriter(text, onUpdate) {
    return new Promise(function (resolve) {
      let i = 0;
      const step = 3;                       // 每次吐 3 个字，太快看不清，太慢像卡住
      const timer = setInterval(function () {
        i += step;
        const part = text.slice(0, i);
        onUpdate(part);
        if (i >= text.length) {
          clearInterval(timer);
          resolve(text);
        }
      }, 26);
    });
  }

  /* ==========================================================================
   * 9. 主流程
   * ======================================================================== */
  async function ask(rawText) {
    const text = rawText.trim();
    if (!text || busy) return;

    busy = true;
    sendBtn.disabled = true;
    showBanner(null);

    appendUser(text);
    history.push({ role: 'user', content: text });

    // 先检索，再作答：这一步是整个方案"有依据"的关键
    const works = retrieveWorks(text, 3);
    const messages = buildMessages(works);
    const ui = appendAiPlaceholder();

    let answerText = '';

    try {
      if (config.apiKey || serverKeyReady) {
        answerText = await callDeepSeek(messages, function (partial) {
          writeBubble(ui.bubble, partial, false);
        });

        if (!answerText) throw new Error('模型返回了空内容，请重试。');
        writeBubble(ui.bubble, answerText, true);
        statusText.textContent = '在线 · DeepSeek 已响应';
        statusDot.classList.remove('is-offline');
      } else {
        // 离线模式：本地拼答案
        answerText = localAnswer(text, works);
        await typewriter(answerText, function (partial) {
          writeBubble(ui.bubble, partial, false);
        });
        writeBubble(ui.bubble, answerText, true);
      }

      history.push({ role: 'assistant', content: answerText });
      appendRefs(ui.refs, works);
    } catch (err) {
      // 任何失败都降级到本地回答，保证演示不中断；同时把原因写在提示条里
      console.warn('[chat] 在线请求失败：', err);
      showBanner('error', (err.message || '请求失败') + ' 已自动切换为离线演示回答。');

      answerText = localAnswer(text, works);
      ui.bubble.innerHTML = '';
      await typewriter(answerText, function (partial) {
        writeBubble(ui.bubble, partial, false);
      });
      writeBubble(ui.bubble, answerText, true);

      history.push({ role: 'assistant', content: answerText });
      appendRefs(ui.refs, works);

      statusText.textContent = '离线演示 · 本地档案检索';
      statusDot.classList.add('is-offline');
    } finally {
      // 历史太长会撑爆 token，只留最近 10 条
      if (history.length > 10) history = history.slice(-10);
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  /* ==========================================================================
   * 10. 事件绑定
   * ======================================================================== */

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const value = input.value;
    input.value = '';
    input.style.height = 'auto';
    ask(value);
  });

  // Enter 发送，Shift + Enter 换行
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();     // 触发 submit 事件，走同一套逻辑
    }
  });

  // 输入框随内容长高，最多 140px
  input.addEventListener('input', function () {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  });

  // 示例问题：点一下直接发出
  quickQuestions.addEventListener('click', function (e) {
    const btn = e.target.closest('.q-btn');
    if (!btn) return;
    input.value = btn.textContent.trim();
    form.requestSubmit();
  });

  // 清空对话
  clearBtn.addEventListener('click', function () {
    history = [];
    log.innerHTML = openingHTML;
    bannerBox.innerHTML = '';
    input.value = '';
    input.focus();
  });

  /* ---------- 配置保存 / 清除 ---------- */
  saveConfigBtn.addEventListener('click', function () {
    config.apiKey = apiKeyInput.value.trim();
    config.model = modelSelect.value;
    config.endpoint = endpointInput.value.trim();
    saveConfig(config);
    refreshStatus();

    if (!config.apiKey) {
      showBanner('info', '未填写 Key，当前为离线演示模式：回答由本地档案拼装，不会联网。');
    } else if (location.protocol === 'file:') {
      showBanner('info', '检测到以 file:// 打开页面，浏览器会拦截跨域请求。请改用 node server.js 启动后再提问。');
    } else {
      showBanner('info', '设置已保存。首次提问会经本机代理转发到 DeepSeek，请留意终端输出。');
    }
  });

  clearConfigBtn.addEventListener('click', function () {
    config = Object.assign({}, DEFAULT_CONFIG);
    localStorage.removeItem(CONFIG_KEY);
    apiKeyInput.value = '';
    endpointInput.value = defaultEndpoint();
    modelSelect.value = DEFAULT_CONFIG.model;
    refreshStatus();
    showBanner('info', '已清除 Key，切换为离线演示模式。');
  });

  /* ==========================================================================
   * 11. 初始化
   * ======================================================================== */
  apiKeyInput.value = config.apiKey;
  modelSelect.value = config.model;
  endpointInput.value = endpoint();
  refreshStatus();

  if (location.protocol === 'file:') {
    showBanner('info', '当前是直接双击打开的（file://）。在线问答需先运行 node server.js，再用浏览器访问它给出的地址。');
  } else if (!config.apiKey) {
    showBanner('info', '未配置 API Key，当前为离线演示模式。填入 Key 后即可调用 DeepSeek。');
  }

  /* 探测服务端是否已配置 Key：Render 上把 Key 放环境变量，前端就不用填了 */
  if (location.protocol !== 'file:') {
    fetch('/api/health')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.serverKey) {
          serverKeyReady = true;
          refreshStatus();
          showBanner('info', '平台已配置 DeepSeek Key，无需在前端填写，直接提问即可。');
        }
      })
      .catch(function () { /* 代理没启动就保持离线演示，不影响浏览 */ });
  }
});
