// 统计路由：GET /api/stats?days=30
'use strict';

const { computeStats } = require('../stats');
const { sendJson } = require('../http');

module.exports = function handleStats({ method, url, res }) {
  if (method === 'GET') {
    return sendJson(res, 200, computeStats(Number(url.searchParams.get('days') || 30)));
  }
  return false;
};
