/**
 * netlify/functions/chat.mjs —— 云端版 /api/chat 代理（Netlify Functions v2）
 * ----------------------------------------------------------------------------
 * 和本地 server.js 里的 handleChat 完全等价：
 *   浏览器 → 本函数（同源）→ api.deepseek.com（服务端请求，不受浏览器同源限制）
 * 也就是"跨域问题"的标准解法：不跨域的那一段放到服务端。
 *
 * 流式响应（打字机效果）通过 Response.body 直接透传，Netlify v2 支持流式返回。
 *
 * 环境变量：DEEPSEEK_API_KEY（在 Netlify 控制台 Site settings → Environment variables 里配）
 * ----------------------------------------------------------------------------
 */

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';

/** 统一的 CORS 头，方便你从别的域名直接调这个函数 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

/** 返回 JSON 的小工具 */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS }
  });
}

export default async function handler(req) {
  // 预检请求直接放行
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  if (req.method !== 'POST') {
    return json({ error: '不支持的方法，请用 POST' }, 405);
  }

  // 1. 读请求体（model / messages / stream 等，原样透传）
  let payload;
  try {
    payload = await req.json();
  } catch (e) {
    return json({ error: '请求体不是合法 JSON' }, 400);
  }

  // 2. 决定用谁的 Key：优先浏览器传的，其次平台环境变量
  let auth = req.headers.get('authorization') || '';
  const serverKey = process.env.DEEPSEEK_API_KEY || '';
  if (!auth && serverKey) auth = 'Bearer ' + serverKey;

  if (!auth) {
    return json({ error: '缺少 API Key：请在页面"模型设置"里填写，或在 Netlify 环境变量里配置 DEEPSEEK_API_KEY' }, 401);
  }

  // 3. 转发给 DeepSeek，并把流原样回传
  try {
    const upstream = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify(payload)
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        ...CORS
      }
    });
  } catch (err) {
    return json({ error: '转发到 DeepSeek 失败：' + err.message }, 502);
  }
}

// v2 函数：直接挂在 /api/chat 上，前端不用改地址
export const config = { path: '/api/chat' };
