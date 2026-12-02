/**
 * netlify/functions/health.mjs —— 健康检查 /api/health
 * ----------------------------------------------------------------------------
 * 前端 chat.js 启动时会请求它，用来判断"平台是否已经配好 Key"：
 *   serverKey: true  → 前端不用填 Key，直接进在线模式
 *   serverKey: false → 前端提示"离线演示模式"，仍可浏览作品
 * ----------------------------------------------------------------------------
 */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  return new Response(JSON.stringify({
    ok: true,
    serverKey: !!process.env.DEEPSEEK_API_KEY,   // 只告诉前端"有没有"，绝不返回 Key 本身
    time: new Date().toISOString()
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS }
  });
}

export const config = { path: '/api/health' };
