// 提醒路由：轮询当前响铃队列 + 即将到来的提醒 + 今日任务进度
'use strict';

const { collectReminders } = require('../reminders');
const { sendJson } = require('../http');

module.exports = function handleReminders({ method, id, res }) {
  if (method === 'GET' && !id) return sendJson(res, 200, collectReminders());
  return sendJson(res, 405, { error: 'Method Not Allowed' });
};
