import WS from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/ws/index.js';
import fs from 'node:fs';

/**
 * 后台监听 @menu 广播 90 秒，把收到的每一条追加到日志文件。
 * 用户在这期间手动改价，日志里就会留下证据。
 */
const LOG = 'C:/Users/Public/wb-p0-ws/.verify/menu-broadcast.log';
fs.writeFileSync(LOG, `监听开始 ${new Date().toISOString()}\n`);

const mon = new WS('ws://8.218.78.55/ws', { headers: { Host: 'urbradar.com' } });
mon.on('open', () => {
  mon.send(JSON.stringify({ subscribe: '@menu' }));
  fs.appendFileSync(LOG, '已订阅 @menu\n');
});
mon.on('message', (m) => {
  try {
    const d = JSON.parse(String(m));
    if (d.topic !== '@menu') return;
    const dishes = d.payload?.dishes || [];
    const sample = dishes.slice(0, 3).map((x) => `${x.name}:${x.price}`).join(' , ');
    fs.appendFileSync(LOG, `[${new Date().toISOString()}] 收到广播 by=${d.by} 菜品数=${dishes.length} 样本=${sample}\n`);
  } catch (e) {
    fs.appendFileSync(LOG, '解析失败: ' + String(e).slice(0, 60) + '\n');
  }
});
mon.on('error', (e) => fs.appendFileSync(LOG, 'WS错误: ' + String(e).slice(0, 80) + '\n'));

setTimeout(() => {
  fs.appendFileSync(LOG, '监听结束\n');
  mon.close();
  process.exit(0);
}, 90000);
