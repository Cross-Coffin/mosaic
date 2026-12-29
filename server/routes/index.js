// 各资源路由处理器：resource 段 → 处理函数
'use strict';

module.exports = {
  health: require('./health'),
  events: require('./events'),
  reminders: require('./reminders'),
  goals: require('./goals'),
  moods: require('./moods'),
  stats: require('./stats'),
  settings: require('./settings'),
  backup: require('./backup'),
  trash: require('./trash'),
  search: require('./search'),
};
