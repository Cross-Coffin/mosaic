// Mosaic —— 个人本机日程拼图
// 零依赖 Node.js 本机服务器：仅使用内置模块。启动：node server.js（默认 http://127.0.0.1:8730）
//
// 代码分层：
//   server/store.js      JSON 文件数据层 + 内存 store + persist()
//   server/dates.js      日期/事件字段纯函数
//   server/reminders.js  闹钟排程计算 + 到点推进 + 提醒队列收集
//   server/stats.js      统计聚合
//   server/http.js       JSON 响应 / 请求体 / 静态文件 / 路由拆段
//   server/routes/*.js   各资源（events / goals / moods / reminders / stats / settings）处理器
'use strict';

const http = require('http');
const { DATA_DIR, isReadOnly, getReadOnlyReason } = require('./server/store');
const { sendJson, serveStatic, parseRoute, applySecurityHeaders } = require('./server/http');
const routes = require('./server/routes');
const { getHealthInfo } = routes.health;

const PORT = Number(process.env.PORT || 8730);
const HOST = process.env.HOST || '127.0.0.1';

async function handleRequest(req, res) {
  applySecurityHeaders(res);
  // 实例 token：Electron 轮询提醒时校验，确认仍是启动时握手的那一个本地服务
  res.setHeader('X-Mosaic-Instance', getHealthInfo().instanceId);
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  const seg = parseRoute(url.pathname);
  const method = req.method || 'GET';
  try {
    // 静态资源（public/ 下的页面、样式、脚本、图标）
    if (seg[0] !== 'api') {
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405); res.end('Method Not Allowed'); return;
      }
      return serveStatic(res, url.pathname, method === 'HEAD');
    }

    const handler = routes[seg[1]];
    if (handler) {
      // 只读保护：数据 schema 高于当前程序时，所有写请求在进入路由前统一拒绝（不修改任何文件）
      if (method !== 'GET' && method !== 'HEAD' && isReadOnly()) {
        return sendJson(res, 503, { error: `${getReadOnlyReason()}。当前为只读保护，未写入任何数据；请升级 Mosaic 后再修改` });
      }
      const handled = await handler({
        method,
        id: seg[2] || null,
        sub: seg[3] || null,
        subId: seg[4] || null,
        url, req, res,
      });
      if (handled) return;
    }
    return sendJson(res, 404, { error: '未知接口' });
  } catch (e) {
    if (res.headersSent) {
      try { res.end(); } catch (_) { /* ignore */ }
      return;
    }
    if (e && e.message === 'invalid json') return sendJson(res, 400, { error: '请求体不是有效的 JSON' });
    if (e && e.message === 'body too large') return sendJson(res, 413, { error: '请求体过大' });
    console.error('[mosaic] 请求处理错误:', e);
    return sendJson(res, 500, { error: e.message || '服务器内部错误' });
  }
}

// 每次 startServer() 都创建独立的 http.Server：端口冲突换端口、或测试里另起实例时互不影响
function createServer() {
  return http.createServer(handleRequest);
}

function startServer(port = PORT, host = HOST) {
  const server = createServer();
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      console.log('────────────────────────────────────────');
      console.log('  MOSAIC');
      console.log(`  已启动： http://${host}:${port}`);
      console.log('  数据目录：', DATA_DIR);
      console.log('────────────────────────────────────────');
      resolve(server);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    // EADDRINUSE 等监听错误后可以再次 listen 其它端口（Electron 握手失败换端口依赖这一点）
    server.listen(port, host);
  });
}

// 命令行直接运行（node server.js）时自动启动；被 Electron require 时由 main.js 控制
if (require.main === module) {
  startServer().catch((e) => {
    console.error('[mosaic] 服务器启动失败:', e.message);
    process.exit(1);
  });
}

module.exports = { createServer, startServer, PORT, HOST, DATA_DIR };
