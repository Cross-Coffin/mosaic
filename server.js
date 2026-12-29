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
const { DATA_DIR } = require('./server/store');
const { sendJson, serveStatic, parseRoute } = require('./server/http');
const routes = require('./server/routes');

const PORT = Number(process.env.PORT || 8730);
const HOST = process.env.HOST || '127.0.0.1';

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const seg = parseRoute(url.pathname);
  const method = req.method;

  // 静态资源（public/ 下的页面、样式、脚本、图标）
  if (seg[0] !== 'api') {
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405); res.end('Method Not Allowed'); return;
    }
    return serveStatic(res, url.pathname);
  }

  try {
    const handler = routes[seg[1]];
    if (handler) {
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
    console.error('[mosaic] 请求处理错误:', e);
    return sendJson(res, 500, { error: e.message || '服务器内部错误' });
  }
});

function startServer(port = PORT, host = HOST) {
  return new Promise((resolve, reject) => {
    const srv = server.listen(port, host, () => {
      console.log('────────────────────────────────────────');
      console.log('  MOSAIC');
      console.log(`  已启动： http://${host}:${port}`);
      console.log('  数据目录：', DATA_DIR);
      console.log('────────────────────────────────────────');
      resolve(srv);
    });
    srv.on('error', reject);
  });
}

// 命令行直接运行（node server.js）时自动启动；被 Electron require 时由 main.js 控制
if (require.main === module) {
  startServer().catch((e) => {
    console.error('[mosaic] 服务器启动失败:', e.message);
    process.exit(1);
  });
}

module.exports = { server, startServer, PORT, HOST, DATA_DIR };
