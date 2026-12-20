// 用最小模拟页面验证养成指南解析，不需要登录或联网。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = path.resolve(__dirname, '..', 'userscript', 'zzz-onedragon-team-exporter.user.js');
const code = fs.readFileSync(script, 'utf8');
assert.doesNotMatch(code, /game-record|buddy|buddies|邦布|GM_(?:set|get|delete)Value/i);
const env = {
  window: {XMLHttpRequest: class {}},
  document: {readyState:'loading', addEventListener() {}},
  location: new URL('https://act.mihoyo.com/zzz/gt/character-builder-h/index.html'),
  URL, URLSearchParams,
};
vm.runInNewContext(code.replace("  if (document.readyState === 'loading')",
  "  globalThis.readDiscs=attachDiscs; if (document.readyState === 'loading')"), env);
const equip = [{id:1, name:'示例[1]', level:15, equipment_type:1, rarity:'S',
  equip_suit:{name:'示例'}, main_properties:[{property_name:'生命值',base:'2200'}],
  properties:[{property_name:'暴击率',base:'7.2%',add:2}], unknown:'不应保留'}];
const snapshot = {avatars:[1,2,3,4,5,6].map(avatar_id=>({
  avatar_id, unlocked:avatar_id!==5, is_teaser:avatar_id===6
}))};
const details = new Map([
  [1,{equip, plan:{item:{equip:[]}}}], [2,{equip:[]}], [3,{plan:{item:{equip}}}],
  [4,{equip:[...equip,...equip]}], [5,{equip}], [6,{equip}],
]);
assert.match(env.readDiscs(snapshot,details), /1 件.*2\/4 人/);
const [first, second, ...others] = snapshot.avatars;
assert.equal(first.drive_discs[0].properties[0].level,2);
assert.equal(first.drive_discs[0].properties[0].base,'7.2%');
assert.equal(second.drive_discs.length,0);
assert.ok(others.every(a=>!('drive_discs' in a)));
assert.ok(!JSON.stringify(snapshot).includes('不应保留'));
console.log('养成指南解析、实装盘与目标盘区分、空位及错误数据测试通过。');
