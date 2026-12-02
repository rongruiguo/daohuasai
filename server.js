/**
 * server.js —— 本地静态服务器 + DeepSeek 接口代理（零依赖，Node 18+ 即可跑）
 * ----------------------------------------------------------------------------
 * 为什么需要它？（这就是"跨域问题"的解决办法）
 *
 *   浏览器有同源策略：页面从 http://localhost:5173 打开时，直接 fetch
 *   https://api.deepseek.com 属于跨域请求，DeepSeek 的响应没有带上
 *   Access-Control-Allow-Origin，浏览器会直接把响应拦在浏览器这一层，报
 *   "has been blocked by CORS policy"。这是浏览器行为，改前端代码绕不过去。
 *
 *   正确解法：让"同源的服务端"去请求 DeepSeek。
 *   浏览器 → 本机 server.js（同源，不跨域）→ DeepSeek（服务端请求，无同源限制）
 *   本文件就是那个最简代理：静态托管 + /api/chat 转发，一个文件、零依赖。
 *
 * 启动：
 *   node server.js                        本地：http://127.0.0.1:5173
 *   Render 等平台：自动读取 PORT，监听 0.0.0.0
 *
 * 环境变量：
 *   PORT                         平台注入的端口（Render 会自动给）
 *   HOST                         监听地址，本地默认 127.0.0.1，Render 上自动 0.0.0.0
 *   DEEPSEEK_API_KEY=sk-xxx      服务端配置 Key（前端就不用再填，线上推荐这么用）
 * ----------------------------------------------------------------------------
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');

const ROOT = __dirname;                                   // 静态文件根目录
const IS_RENDER = !!process.env.RENDER;                   // Render 会注入 RENDER=true
const PORT = Number(process.env.PORT) || 5173;
// 本地只监听回环地址，不把服务暴露到局域网；Render 上必须监听 0.0.0.0
const HOST = process.env.HOST || (IS_RENDER ? '0.0.0.0' : '127.0.0.1');
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const SERVER_KEY = process.env.DEEPSEEK_API_KEY || '';    // 服务端兜底 Key（可选）

/* 常见静态文件的 MIME 类型，够这个项目用 */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

/* 统一的响应头：顺便放开 CORS，方便从别的端口调试页面 */
function baseHeaders(extra) {
  return Object.assign({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  }, extra || {});
}

function sendText(res, status, text, type) {
  res.writeHead(status, baseHeaders({ 'Content-Type': type || 'text/plain; charset=utf-8' }));
  res.end(text);
}

/* ---------------------------------------------------------------------------
 * 1. 代理：POST /api/chat
 *    浏览器把请求体（model / messages / stream…）原样发过来，
 *    这里补上 Authorization 再转发给 DeepSeek，并把响应流原样回传。
 * ------------------------------------------------------------------------- */
async function handleChat(req, res) {
  let raw = '';
  try {
    for await (const chunk of req) raw += chunk;
  } catch (e) {
    return sendText(res, 400, '读取请求体失败');
  }

  let payload;
  try {
    payload = JSON.parse(raw || '{}');
  } catch (e) {
    return sendText(res, 400, JSON.stringify({ error: '请求体不是合法 JSON' }), 'application/json');
  }

  // 优先用浏览器传来的 Key，其次用服务端环境变量
  let auth = req.headers['authorization'] || '';
  if (!auth && SERVER_KEY) auth = 'Bearer ' + SERVER_KEY;

  if (!auth) {
    return sendText(res, 401, JSON.stringify({
      error: '缺少 API Key：请在前端"模型设置"里填写，或启动时设置环境变量 DEEPSEEK_API_KEY'
    }), 'application/json');
  }

  const started = Date.now();
  try {
    const upstream = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': auth
      },
      body: JSON.stringify(payload)
    });

    console.log('[proxy] POST /api/chat ->', upstream.status, '(' + (Date.now() - started) + 'ms)');

    res.writeHead(upstream.status, baseHeaders({
      'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no'          // 告诉可能的反向代理不要缓冲，保证流式
    }));

    if (upstream.body) {
      // 把 Web ReadableStream 转成 Node 流，逐块吐给浏览器
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end(await upstream.text());
    }
  } catch (err) {
    console.error('[proxy] 转发失败：', err.message);
    sendText(res, 502, JSON.stringify({ error: '转发到 DeepSeek 失败：' + err.message }), 'application/json');
  }
}

/* ---------------------------------------------------------------------------
 * 2. 静态文件
 * ------------------------------------------------------------------------- */
function serveStatic(req, res, pathname) {
  // 先把 URL 解码（中文目录名需要），再去掉查询串
  let decoded;
  try {
    decoded = decodeURIComponent(pathname.split('?')[0]);
  } catch (e) {
    return sendText(res, 400, '路径编码有误');
  }

  if (decoded === '/') decoded = '/index.html';

  // 归一化后必须仍落在 ROOT 内，防止 ../../ 读取到项目外
  const filePath = path.normalize(path.join(ROOT, decoded));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    return sendText(res, 403, '禁止访问');
  }

  fs.stat(filePath, function (err, stat) {
    if (err) {
      return sendText(res, 404, '404 Not Found：' + decoded + '\n如果你要看首页，请访问 http://' + HOST + ':' + PORT + '/');
    }

    // 访问的是目录就补 index.html
    const finalPath = stat.isDirectory() ? path.join(filePath, 'index.html') : filePath;

    fs.readFile(finalPath, function (readErr, content) {
      if (readErr) return sendText(res, 404, '404 Not Found');
      const ext = path.extname(finalPath).toLowerCase();
      res.writeHead(200, baseHeaders({
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'      // 开发阶段别缓存，改代码刷新就生效
      }));
      res.end(content);
    });
  });
}

/* ---------------------------------------------------------------------------
 * 3. 服务入口
 * ------------------------------------------------------------------------- */
const server = http.createServer(function (req, res) {
  // 预检请求直接放行
  if (req.method === 'OPTIONS') {
    res.writeHead(204, baseHeaders());
    return res.end();
  }

  const url = new URL(req.url, 'http://' + HOST + ':' + PORT);

  if (req.method === 'POST' && url.pathname === '/api/chat') {
    return handleChat(req, res);
  }

  // 健康检查：前端/调试时能确认代理是否起来了
  if (url.pathname === '/api/health') {
    return sendText(res, 200, JSON.stringify({
      ok: true,
      serverKey: !!SERVER_KEY,
      time: new Date().toISOString()
    }), 'application/json');
  }

  if (req.method === 'GET') return serveStatic(req, res, url.pathname);

  sendText(res, 405, '不支持的方法');
});

server.listen(PORT, HOST, function () {
  // Render 会注入 RENDER_EXTERNAL_URL，本地则是 127.0.0.1
  const publicUrl = process.env.RENDER_EXTERNAL_URL || ('http://127.0.0.1:' + PORT);
  const line = '='.repeat(56);
  console.log('\n' + line);
  console.log('  刀画数字档案 · 服务已启动');
  console.log('  ' + line);
  console.log('  页面地址：  ' + publicUrl);
  console.log('  问答代理：  POST /api/chat  ->  api.deepseek.com');
  console.log('  运行环境：  ' + (IS_RENDER ? 'Render（监听 ' + HOST + ':' + PORT + '）' : '本地'));
  console.log('  代理状态：  ' + (SERVER_KEY ? '已读取 DEEPSEEK_API_KEY' : '未配置服务端 Key（可在页面里填）'));
  console.log('  停止服务：  Ctrl + C');
  console.log(line + '\n');
});

// 端口被占用时给一句人话，而不是抛一堆栈
server.on('error', function (err) {
  if (err.code === 'EADDRINUSE') {
    console.error('\n端口 ' + PORT + ' 已被占用。换一个端口启动：\n' +
      '  macOS / Linux：      PORT=5174 node server.js\n' +
      '  Windows PowerShell： $env:PORT=5174; node server.js\n');
    process.exit(1);
  }
  throw err;
});
