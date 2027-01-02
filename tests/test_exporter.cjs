const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(resolve(__dirname, '../userscript/zzz-onedragon-team-exporter.user.js'), 'utf8');
assert.doesNotMatch(script, /game-record|buddy|buddies|邦布|GM_(?:set|get|delete)Value/i);

function setup(
  failureConfig = 0,
  {
    storage = new Map(),
    scriptInfo,
    uid = '12345678',
    region = 'test',
    acquired = false,
    extraLocked = [],
    detailById = {},
    extraDetailFailure = null,
    onExtraDetailRequest = null,
    omitDetailIds = new Set(),
  } = {}
) {
  const elements = new Map();
  function element() {
    return {
      value: '', dataset: {}, style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(event, callback) { this[event] = callback; },
      children: [],
      appendChild(child) { this.children.push(child); },
      setAttribute() {}, querySelectorAll() { return []; },
      querySelector(selector) {
        if (!elements.has(selector)) elements.set(selector, element());
        return elements.get(selector);
      },
    };
  }
  const calls = [];
  const detailCalls = [];
  const requests = [];
  const role = { game_uid: uid, region };
  const list = [
    { avatar: { id: 102, name_mi18n: '卡芙卡' }, is_teaser: !acquired, unlocked: acquired },
    { avatar: { id: 101, name_mi18n: '已有' }, unlocked: true },
    { avatar: { id: 103, name_mi18n: '未拥有', rarity: 'S' } },
    { avatar: { id: 104, name_mi18n: '其他', rarity: 'A' } },
    ...extraLocked,
  ];
  const resolveFailure = payload => {
    if (typeof failureConfig === 'function') return failureConfig(payload);
    if (typeof failureConfig === 'number' && failureConfig !== 0 && payload.avatar_id === 102) {
      return { retcode: failureConfig, message: '预告尚未开放' };
    }
    return null;
  };
  const window = {
    XMLHttpRequest: class {},
    async fetch(url, init) {
      requests.push(url);
      let data;
      if (url.includes('avatar_basic_list')) data = { list };
      else if (url.includes('batch_avatar_detail_v2')) {
        const reqIds = JSON.parse(init.body).avatar_list.map(item => item.avatar_id);
        detailCalls.push(reqIds);
        const isExtraBatch = reqIds.some(id => {
          const entry = list.find(item => item.avatar.id === id);
          return entry && !entry.unlocked;
        });
        if (!isExtraBatch) {
          assert.deepEqual(reqIds, acquired ? [102, 101] : [101]);
        } else {
          if (typeof onExtraDetailRequest === 'function') onExtraDetailRequest(reqIds, role);
          if (extraDetailFailure) {
            return {
              ok: true,
              json: async () => ({
                retcode: extraDetailFailure.retcode,
                message: extraDetailFailure.message || '详情暂不可用',
              }),
            };
          }
        }
        data = {
          list: reqIds
            .filter(id => !omitDetailIds.has(id))
            .map(id => {
              const base = list.find(entry => entry.avatar.id === id);
              if (!base) return null;
              const extra = detailById[id] || {};
              return {
                ...base,
                ...extra,
                avatar: { ...base.avatar, ...(extra.avatar || {}) },
              };
            })
            .filter(Boolean),
        };
      } else if (url.includes('item_list')) data = { weapon: [] };
      else {
        assert.match(url, /avatar_calc/);
        const payload = JSON.parse(init.body);
        calls.push(payload);
        const fail = resolveFailure(payload);
        if (fail) {
          if (fail.httpStatus) {
            return { ok: false, status: fail.httpStatus, json: async () => ({}) };
          }
          return { ok: true, json: async () => ({ retcode: fail.retcode, message: fail.message || '接口异常' }) };
        }
        data = {
          user_owns_materials: { 10: 200, 20: 6 },
          skill_consume: [
            { id: 20, name: '高维数据：测试', cnt: 60 },
            { id: 30, name: '测试周本', cnt: 9 },
          ],
        };
      }
      return { ok: true, json: async () => ({ retcode: 0, data }) };
    },
  };
  const body = element();
  runInNewContext(script, {
    GM_info: scriptInfo,
    window, location: { hostname: 'act.mihoyo.com' }, AbortController,
    document: {
      cookie: '', head: element(), body, getElementById() { return null; },
      createElement: element, createDocumentFragment: element,
    },
    localStorage: {
      getItem: key => key.startsWith('@me/') ? JSON.stringify(role) : storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    setTimeout(callback, delay) { if (delay < 15000) callback(); }, clearTimeout() {},
  });
  const get = selector => elements.get(selector);
  const showLocked = () => get('#stb-filter-pills').click({
    target: { closest: () => ({ dataset: { filter: 'locked' } }) },
  });
  const showUnlocked = () => get('#stb-filter-pills').click({
    target: { closest: () => ({ dataset: { filter: 'unlocked' } }) },
  });
  const toggle = (id, checked) => get('#stb-zzz-list').change({
    target: { dataset: { extraId: String(id) }, checked },
  });
  const clickMain = () => get('#stb-collect-btn').click();
  const clickRoster = () => get('#stb-roster-btn').click();
  async function readRoster() {
    const previousCalls = calls.length;
    await clickRoster();
    assert.equal(calls.length, previousCalls);
    assert.equal(get('#stb-collect-label').textContent, '开始采集材料', get('#stb-status-text').textContent);
    assert.equal(get('#stb-pipeline-pct').textContent, '待确认范围');
    assert.equal(get('#stb-copy-btn').disabled, true);
    assert.equal(get('#stb-download-btn').disabled, true);
    assert.ok(!window.__stbLastSnapshotJson);
  }
  async function collect() {
    await clickMain();
    const status = get('#stb-status-text').textContent;
    assert.ok(window.__stbLastSnapshotJson, status);
    const counter = get('#stb-probe-counter').textContent;
    return { snapshot: JSON.parse(window.__stbLastSnapshotJson), calls, status, counter };
  }
  return {
    get,
    panel: body.children.find(child => child.id === 'stb-zzz-panel'),
    showLocked,
    showUnlocked,
    toggle,
    readRoster,
    clickMain,
    clickRoster,
    collect,
    requests,
    calls,
    detailCalls,
    role,
  };
}

test('默认单次点击直接串联读取名单并只采集已拥有角色，图鉴保留全部代理人', async () => {
  const ui = setup();
  assert.equal(ui.get('#stb-collect-label').textContent, '采集快照数据');
  assert.equal(ui.get('#stb-collect-num').textContent, '1');
  assert.equal(ui.get('#stb-copy-num').textContent, '2');
  const { snapshot, calls, counter } = await ui.collect();
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101]);
  assert.equal(snapshot.avatars.length, 4);
  assert.deepEqual(Object.keys(snapshot.avatar_materials), ['101']);
  assert.equal(counter, '已采 1 / 1');
  assert.equal(ui.get('#stb-extra-tools').hidden, true);
  assert.equal(ui.get('#stb-copy-btn').disabled, false);
  assert.equal(ui.get('#stb-collect-label').textContent, '重新采集数据');
});

test('先读名单自动展示未拥有且确认前不查材料，完成后增删加选支持增量补采与零请求更新', async () => {
  const ui = setup();
  await ui.readRoster();
  assert.equal(ui.get('#stb-extra-tools').hidden, false);
  assert.equal(ui.get('#stb-collect-num').textContent, '1');
  assert.equal(ui.get('#stb-copy-num').textContent, '2');
  assert.match(ui.requests[0], /avatar_basic_list/);

  ui.toggle(102, true);
  ui.toggle(103, true);
  ui.toggle(103, false);
  assert.equal(ui.calls.length, 0);
  assert.equal(ui.get('#stb-stage2-detail').textContent, '已拥有 1 位 + 加选 1 位');
  assert.match(ui.get('#stb-collect-sub').textContent, /共 2 位/);

  const { snapshot, calls, counter } = await ui.collect();
  assert.equal(ui.requests.filter(url => url.includes('avatar_basic_list')).length, 1);
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102]);
  assert.deepEqual(snapshot.selected_avatar_ids, [101]);
  assert.equal(counter, '已采 2 / 2');
  assert.equal(ui.get('#stb-copy-btn').disabled, false);

  // 增选 103：旧快照失效，只增量补采 103（不重查 101/102，不重读名单）
  ui.toggle(103, true);
  assert.equal(ui.get('#stb-copy-btn').disabled, true);
  assert.equal(ui.get('#stb-download-btn').disabled, true);
  assert.equal(ui.get('#stb-collect-label').textContent, '补采新增材料');
  assert.match(ui.get('#stb-collect-sub').textContent, /补采 1 位 · 复用 2 位/);
  const added = await ui.collect();
  assert.deepEqual(added.calls.map(payload => payload.avatar_id), [101, 102, 103]);
  assert.deepEqual(Object.keys(added.snapshot.avatar_materials), ['101', '102', '103']);
  assert.equal(added.counter, '已采 3 / 3');

  // 取消 102 和 103：旧快照失效，复用缓存零网络请求更新快照
  ui.toggle(102, false);
  ui.toggle(103, false);
  assert.equal(ui.get('#stb-copy-btn').disabled, true);
  assert.equal(ui.get('#stb-collect-label').textContent, '更新快照数据');
  const trimmed = await ui.collect();
  assert.deepEqual(trimmed.calls.map(payload => payload.avatar_id), [101, 102, 103]);
  assert.deepEqual(Object.keys(trimmed.snapshot.avatar_materials), ['101']);
  assert.equal(trimmed.counter, '已采 1 / 1');
  for (const api of ['avatar_basic_list', 'item_list']) {
    assert.equal(ui.requests.filter(url => url.includes(api)).length, 1);
  }
  // 阶段 1 读已拥有 [101]，首次采加选补读 [102]，增量补采仅补读 [103]，取消加选零额外请求
  assert.deepEqual(ui.detailCalls, [[101], [102], [103]]);
});

test('未拥有按编号倒序，切换方向不影响已拥有的等级排序或采集范围', async () => {
  const ui = setup();
  await ui.readRoster();
  const sort = ui.get('#stb-sort-btn');
  const list = ui.get('#stb-zzz-list');
  const visibleIds = () => list.children.at(-1).children.map(card => Number(card.dataset.avatarId));
  assert.match(sort.innerHTML, /编号降序/);
  assert.deepEqual(visibleIds(), [104, 103, 102]);
  ui.toggle(104, true);
  sort.click();
  assert.match(sort.innerHTML, /编号升序/);
  assert.deepEqual(visibleIds(), [102, 103, 104]);
  await ui.showUnlocked();
  assert.match(sort.innerHTML, /等级降序/);
  await ui.showLocked();
  assert.deepEqual(visibleIds(), [102, 103, 104]);
  sort.click();
  assert.deepEqual(visibleIds(), [104, 103, 102]);
  const { calls } = await ui.collect();
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 104]);
});

test('完成后点击重新读取名单停在待确认范围，点击重新采集数据清空缓存全量重采', async () => {
  const ui = setup();
  await ui.collect();
  assert.equal(ui.get('#stb-collect-label').textContent, '重新采集数据');
  assert.equal(ui.get('#stb-roster-label').textContent, '重新读取名单');

  await ui.readRoster();
  assert.equal(ui.requests.filter(url => url.includes('avatar_basic_list')).length, 2);
  assert.equal(ui.calls.length, 1);

  await ui.collect();
  assert.equal(ui.calls.length, 2);

  await ui.collect();
  assert.equal(ui.requests.filter(url => url.includes('avatar_basic_list')).length, 3);
  assert.equal(ui.calls.length, 3);
});

test('阶段之间切换账号时先更新名单，等待新账号确认', async () => {
  const ui = setup();
  await ui.readRoster();
  ui.toggle(102, true);
  ui.role.game_uid = '98765432';
  await ui.clickMain();
  assert.equal(ui.calls.length, 0);
  assert.match(ui.get('#stb-status-text').textContent, /重新确认/);
  assert.equal(ui.get('#stb-extra-count').textContent, '已加选 0 位');
  const { snapshot, calls } = await ui.collect();
  assert.equal(snapshot.role.uid, '***5432');
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101]);
});

test('停止读取后可以重试，连续点击不会越过确认步骤', async () => {
  const ui = setup();
  const pending = ui.clickRoster();
  ui.get('#stb-stop-btn').click();
  await pending;
  assert.equal(ui.get('#stb-collect-label').textContent, '采集快照数据');
  assert.equal(ui.get('#stb-copy-btn').disabled, true);
  await Promise.all([ui.readRoster(), ui.clickMain()]);
  assert.equal(ui.calls.length, 0);
});

test('刷新后读取名单或打开未拥有均恢复选择，取消、全选和清空会保存', async () => {
  const storage = new Map();
  const first = setup(0, { storage });
  await first.showLocked();
  first.toggle(102, true);
  first.toggle(103, true);
  first.toggle(103, false);
  assert.deepEqual([...storage.values()], ['[102]']);

  const direct = await setup(0, { storage }).collect();
  assert.deepEqual(direct.calls.map(payload => payload.avatar_id), [101, 102]);
  assert.deepEqual(direct.snapshot.selected_avatar_ids, [101]);
  const refreshed = setup(0, { storage });
  await refreshed.showLocked();
  assert.equal(refreshed.get('#stb-extra-count').textContent, '已加选 1 位');
  assert.match(refreshed.get('#stb-stage2-detail').textContent, /加选 1 位/);
  refreshed.get('#stb-extra-all').click();

  const all = setup(0, { storage });
  await all.showLocked();
  assert.equal(all.get('#stb-extra-count').textContent, '已加选 3 位');
  all.get('#stb-extra-clear').click();
  assert.equal(storage.size, 0);
  const cleared = await setup(0, { storage }).collect();
  assert.deepEqual(cleared.calls.map(payload => payload.avatar_id), [101]);
});

test('不同账号与区服不共享加选，抽到后自动清理且不重复请求', async () => {
  const storage = new Map();
  const first = setup(0, { storage });
  await first.showLocked();
  first.toggle(102, true);
  for (const other of [{ uid: '98765432' }, { region: 'other' }]) {
    const result = await setup(0, { storage, ...other }).collect();
    assert.deepEqual(result.calls.map(payload => payload.avatar_id), [101]);
  }
  assert.equal(storage.size, 1);
  const acquired = await setup(0, { storage, acquired: true }).collect();
  assert.deepEqual(acquired.calls.map(payload => payload.avatar_id), [102, 101]);
  assert.equal(storage.size, 0);
});

test('保存失败时提示并沿用本页的选择', async () => {
  const storage = new Map();
  storage.set = () => { throw new Error('禁止写入'); };
  const ui = setup(0, { storage });
  await ui.showLocked();
  ui.toggle(102, true);
  assert.match(ui.get('#stb-status-text').textContent, /未能保存/);
  const { calls } = await ui.collect();
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102]);
});

test('按搜索结果全选和清空不影响已拥有角色', async () => {
  const ui = setup();
  await ui.showLocked();
  ui.get('#stb-extra-all').click();
  ui.get('#stb-extra-clear').click();
  ui.get('#stb-search').value = '其他';
  ui.get('#stb-search').input();
  ui.get('#stb-extra-all').click();
  ui.get('#stb-search').value = '';
  ui.get('#stb-search').input();
  const { calls } = await ui.collect();
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 104]);
});

async function collectAll(failureConfig, options = {}) {
  const ui = setup(failureConfig, options);
  await ui.showLocked();
  ui.get('#stb-extra-all').click();
  return ui.collect();
}

test('手动全选后先采集已拥有角色，再采集全部未拥有和预告角色', async () => {
  const { snapshot, calls, counter } = await collectAll();
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102, 103, 104]);
  assert.equal(calls[1].is_teaser, true);
  assert.equal(calls[2].is_teaser, undefined);
  assert.ok(calls.every(payload => payload.avatar_current_level === 1));
  assert.deepEqual(snapshot.avatars.map(avatar => avatar.unlocked), [false, true, false, false]);
  assert.deepEqual(snapshot.selected_avatar_ids, [101]);
  assert.deepEqual(Object.keys(snapshot.avatar_materials), ['101', '102', '103', '104']);
  assert.equal(snapshot.avatar_materials[102].weekly_name, '测试周本');
  assert.equal(snapshot.inventory_by_name['高维数据：测试'], 6);
  assert.equal(counter, '已采 4 / 4');
});

test('单个预告不可用时仍能采集后续角色并保留已有库存', async () => {
  const { snapshot, calls, status, counter } = await collectAll(42);
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102, 103, 104]);
  assert.deepEqual(Object.keys(snapshot.avatar_materials), ['101', '103', '104']);
  assert.deepEqual(snapshot.selected_avatar_ids, [101]);
  assert.equal(snapshot.inventory_by_name['丁尼'], 200);
  assert.match(status, /卡芙卡/);
  assert.equal(counter, '已采 3 / 4');
});

test('登录失效、风控校验与 HTTP 429 立即中止后续请求并保留已完成部分', async () => {
  for (const [label, fail, expectedPattern] of [
    ['登录 -100', { retcode: -100 }, /登录状态已失效/],
    ['登录 10001', { retcode: 10001 }, /登录状态已失效/],
    ['登录 -10001', { retcode: -10001 }, /登录状态已失效/],
    ['风控 10035', { retcode: 10035 }, /触发风控校验/],
    ['风控 10041', { retcode: 10041 }, /触发风控校验/],
    ['风控 1034', { retcode: 1034 }, /触发风控校验/],
    ['限流 429', { httpStatus: 429 }, /HTTP 429/],
  ]) {
    const { snapshot, calls, status } = await collectAll(payload => (payload.avatar_id === 102 ? fail : null));
    assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102], `${label} 不应继续请求后续角色`);
    assert.deepEqual(Object.keys(snapshot.avatar_materials), ['101'], `${label} 应保留已完成部分`);
    assert.match(status, expectedPattern, label);
  }
});

test('连续 3 次未知数值 retcode 触发熔断，不再请求剩余代理人', async () => {
  const { snapshot, calls, status } = await collectAll(
    payload => (payload.avatar_id === 101 ? null : { retcode: 99999, message: '未知异常' }),
    {
      extraLocked: [
        { avatar: { id: 105, name_mi18n: '第五位', rarity: 'S' } },
      ],
    }
  );
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102, 103, 104]);
  assert.deepEqual(Object.keys(snapshot.avatar_materials), ['101']);
  assert.match(status, /连续 3 次接口异常/);
});

test('已拥有角色零额外请求提取官网 plan.item.skill 与 skill_upgrade 回退推荐目标', async () => {
  const ui = setup(0, {
    detailById: {
      101: {
        plan: {
          name: '官方推荐方案',
          item: {
            skill: [
              { skill_type: 1, level: 12 },
              { skill_type: 3, level: 11 },
              { skill_type: 0, level: 9 },
              { skill_type: 2, level: 0 },
              { skill_type: 99, level: 12 },
            ],
          },
        },
      },
      102: {
        plan: { name: '空方案', item: { skill: [{ skill_type: 1, level: 0 }] } },
        avatar: {
          skill_upgrade: {
            first: [1, 3],
            second: [0],
            third: [2, 6],
          },
        },
      },
    },
  });

  // 1) 默认直采：仅已拥有角色，batch_avatar_detail_v2 仍只有 1 次（0 额外请求）
  const first = await ui.collect();
  assert.deepEqual(ui.detailCalls, [[101]]);
  const av101 = first.snapshot.avatars.find(a => a.avatar_id === 101);
  assert.equal(av101.recommended_plan_name, '官方推荐方案');
  assert.deepEqual(av101.recommended_skills, { 0: 9, 1: 12, 3: 11, 5: 7 });
  const av102Before = first.snapshot.avatars.find(a => a.avatar_id === 102);
  assert.equal(av102Before.recommended_skills, undefined);

  // 2) 增量加选未拥有 102：补读 1 次详情，按 skill_upgrade 回退生成推荐目标
  await ui.showLocked();
  ui.toggle(102, true);
  const second = await ui.collect();
  assert.deepEqual(ui.detailCalls, [[101], [102]]);
  const av102After = second.snapshot.avatars.find(a => a.avatar_id === 102);
  assert.equal(av102After.recommended_plan_name, '官方推荐加点');
  assert.deepEqual(av102After.recommended_skills, { 0: 9, 1: 12, 2: 7, 3: 12, 5: 7, 6: 7 });

  // 3) 取消再重新勾选 102：命中缓存，不再重复请求 batch_avatar_detail_v2 或 avatar_calc
  ui.toggle(102, false);
  ui.toggle(102, true);
  await ui.collect();
  assert.deepEqual(ui.detailCalls, [[101], [102]]);
});

test('未拥有角色补读官网推荐详情失败时不影响主材料采集且保留重试机会', async () => {
  const uiFail = setup(0, { extraDetailFailure: { retcode: 42, message: '预告方案暂未开放' } });
  await uiFail.readRoster();
  uiFail.toggle(102, true);
  const { snapshot, calls } = await uiFail.collect();
  assert.deepEqual(calls.map(payload => payload.avatar_id), [101, 102]);
  assert.deepEqual(Object.keys(snapshot.avatar_materials), ['101', '102']);
  const av102 = snapshot.avatars.find(a => a.avatar_id === 102);
  assert.equal(av102.recommended_skills, undefined);
  // 取消后再勾选并更新快照：因上次详情失败未入缓存，允许重新尝试补读详情
  uiFail.toggle(102, false);
  uiFail.toggle(102, true);
  await uiFail.collect();
  assert.deepEqual(uiFail.detailCalls, [[101], [102], [102]]);
});

test('重复 skill_type 取最大值并拒绝布尔/对象等非数字类型，补读期间切号立即中断更新名单', async () => {
  const ui = setup(0, {
    detailById: {
      101: {
        plan: {
          name: '边界校验方案',
          item: {
            skill: [
              { skill_type: 1, level: 12 },
              { skill_type: 1, level: 2 },
              { skill_type: true, level: 11 },
              { skill_type: 0, level: true },
              { skill_type: 2, level: [9] },
              { skill_type: '3', level: '10' },
            ],
          },
        },
      },
    },
  });
  const first = await ui.collect();
  const av101 = first.snapshot.avatars.find(a => a.avatar_id === 101);
  assert.deepEqual(av101.recommended_skills, { 1: 12, 3: 10, 5: 7 });

  // 阶段 2 补读未拥有详情期间切换账号：不得混入旧账号数据，应重新读新账号名单并等待确认
  let switched = false;
  const uiSwitch = setup(0, {
    detailById: {
      102: {
        plan: { name: '异号方案', item: { skill: [{ skill_type: 1, level: 12 }] } },
      },
    },
    onExtraDetailRequest(_reqIds, role) {
      if (!switched) {
        switched = true;
        role.game_uid = '98765432';
      }
    },
  });
  await uiSwitch.readRoster();
  uiSwitch.toggle(102, true);
  await uiSwitch.clickMain();
  assert.equal(uiSwitch.calls.length, 0);
  assert.match(uiSwitch.get('#stb-status-text').textContent, /账号或区服已变更/);
  assert.equal(uiSwitch.get('#stb-collect-label').textContent, '开始采集材料');

  // 失败分支（非零 retcode）期间切换账号：同样必须立即中断并重读名单，不得继续用旧 q 调 avatar_calc
  let switchedOnFail = false;
  const uiSwitchFail = setup(0, {
    extraDetailFailure: { retcode: 42, message: '详情接口异常' },
    onExtraDetailRequest(_reqIds, role) {
      if (!switchedOnFail) {
        switchedOnFail = true;
        role.game_uid = '98765432';
      }
    },
  });
  await uiSwitchFail.readRoster();
  uiSwitchFail.toggle(102, true);
  await uiSwitchFail.clickMain();
  assert.equal(uiSwitchFail.calls.length, 0);
  assert.match(uiSwitchFail.get('#stb-status-text').textContent, /账号或区服已变更/);
  assert.equal(uiSwitchFail.get('#stb-collect-label').textContent, '开始采集材料');
});

test('同批未拥有详情仅返回部分角色时，只缓存已返回角色、缺失角色可重试', async () => {
  const omitDetailIds = new Set([103]);
  const ui = setup(0, {
    omitDetailIds,
    detailById: {
      102: { plan: { name: '方案A', item: { skill: [{ skill_type: 1, level: 12 }] } } },
      103: { plan: { name: '方案B', item: { skill: [{ skill_type: 3, level: 11 }] } } },
    },
  });
  await ui.readRoster();
  ui.toggle(102, true);
  ui.toggle(103, true);
  const first = await ui.collect();
  assert.deepEqual(ui.detailCalls, [[101], [102, 103]]);
  assert.deepEqual(first.snapshot.avatars.find(a => a.avatar_id === 102).recommended_skills, { 1: 12, 5: 7 });
  assert.equal(first.snapshot.avatars.find(a => a.avatar_id === 103).recommended_skills, undefined);

  // 下次请求恢复返回 103：仅重试缺失的 103，已缓存的 102 不再重复请求
  omitDetailIds.delete(103);
  ui.toggle(103, false);
  ui.toggle(103, true);
  const second = await ui.collect();
  assert.deepEqual(ui.detailCalls, [[101], [102, 103], [103]]);
  assert.deepEqual(second.snapshot.avatars.find(a => a.avatar_id === 103).recommended_skills, { 3: 11, 5: 7 });
});

const CATALOG_PROBES = JSON.parse(
  script.match(/const CATALOG_PROBE_IDS = (\[[^\]]+\]);/)[1]
);

function runCatalogScenario({ list, weapons, onFetch = null, scriptInfo, detailById = {}, storage = new Map() }) {
  const elements = new Map();
  function element() {
    return {
      value: '', dataset: {}, style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(event, callback) { this[event] = callback; },
      children: [],
      appendChild(child) { this.children.push(child); },
      setAttribute() {}, querySelectorAll() { return []; },
      querySelector(selector) {
        if (!elements.has(selector)) elements.set(selector, element());
        return elements.get(selector);
      },
    };
  }
  const role = { game_uid: '12345678', region: 'prod_gf_cn' };
  const detailCalls = [];
  const calcCalls = [];
  const window = {
    XMLHttpRequest: class {},
    async fetch(url, init) {
      if (typeof onFetch === 'function') {
        const override = onFetch(url, init, role);
        if (override) return override;
      }
      let data;
      if (url.includes('avatar_basic_list')) data = { list };
      else if (url.includes('batch_avatar_detail_v2')) {
        const reqIds = JSON.parse(init.body).avatar_list.map(item => item.avatar_id);
        detailCalls.push(reqIds);
        data = {
          list: reqIds.map(id => {
            const base = list.find(e => e.avatar.id === id);
            const det = detailById[id] || {};
            const detAvatar = det.avatar || {};
            return {
              ...base,
              ...det,
              avatar: { ...base.avatar, ...detAvatar },
              plan: det.plan || { name: '新方案', item: { skill: [{ skill_type: 1, level: 12 }] } },
            };
          }),
        };
      } else if (url.includes('item_list')) {
        data = { weapon: weapons };
      } else {
        const payload = JSON.parse(init.body);
        calcCalls.push(payload);
        data = {
          user_owns_materials: { 10: 500 },
          skill_consume: [
            { id: 20, name: '高维数据：测试', cnt: 60 },
            { id: 30, name: '测试周本', cnt: 9 },
          ],
        };
      }
      return { ok: true, json: async () => ({ retcode: 0, data }) };
    },
  };
  const body = element();
  runInNewContext(script, {
    GM_info: scriptInfo,
    window, location: { hostname: 'act.mihoyo.com' }, AbortController,
    document: {
      cookie: '', head: element(), body, getElementById() { return null; },
      createElement: element, createDocumentFragment: element,
    },
    localStorage: {
      getItem: key => key.startsWith('@me/') ? JSON.stringify(role) : storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    setTimeout(callback, delay) { if (delay < 15000) callback(); }, clearTimeout() {},
  });
  return { elements, window, detailCalls, calcCalls, role, storage };
}

test('全部已拥有模式：采集所有已拥有角色并仅补探缺失材料家族，自动补采未知新角色、预告带专武也不发 weapon_info', async () => {
  // 完整 18 个探针（前 2 个已拥有、后 16 个未拥有）+ 已知非探针已拥有 1141 + 已知非探针未拥有 1091 + 带专武 ID 的未知预告 1999
  const probeEntries = CATALOG_PROBES.map((id, idx) => ({
    avatar: {
      id,
      name_mi18n: `探针${id}`,
      rarity: 'S',
      element_type: 200 + (idx % 6),
      avatar_profession: (idx % 7) + 1,
    },
    unlocked: idx < 2,
  }));
  const list = [
    ...probeEntries,
    { avatar: { id: 1141, name_mi18n: '莱卡恩', rarity: 'S', element_type: 202, avatar_profession: 2 }, unlocked: true },
    { avatar: { id: 1091, name_mi18n: '雅', rarity: 'S', element_type: 202, avatar_profession: 3 }, unlocked: false },
    {
      avatar: {
        id: 1999,
        name_mi18n: '未来预告带专武',
        rarity: 'S',
        element_type: 205,
        avatar_profession: 6,
        signature_weapon_id: 14199,
      },
      unlocked: false,
      is_teaser: true,
    },
  ];
  const weapons = [1, 2, 3, 4, 5, 6, 7].map(p => ({
    id: 14000 + p, name: `特性${p}音擎`, rarity: 'S', profession: p, user_weapon_info: [],
  }));
  const env = runCatalogScenario({ list, weapons });

  await env.elements.get('#stb-collect-btn').click();
  const snap = JSON.parse(env.window.__stbLastSnapshotJson);
  const status = env.elements.get('#stb-status-text').textContent;
  // 1) 先采全部已拥有（含已知非探针 1141），再补采未知新角色 1999，最后仅补探缺失材料家族：
  //    18 探针中除被 1141 覆盖掉的 1081 外全部按贪心补齐；未拥有且未加选的已知 1091 不采
  const expectedCalls = [1011, 1041, 1141, 1999, 1071, 1331, 1051, 1491, 1561, 1601, 1101, 1371, 1511, 1611, 1021, 1261, 1361, 1401, 1581];
  assert.deepEqual(env.calcCalls.map(p => p.avatar_id), expectedCalls);
  assert.ok(!env.calcCalls.some(p => p.avatar_id === 1091));
  // 2) 未拥有非预告探针自动带 weapon_info；预告 1999 即使带 signature_weapon_id 也绝不带 weapon_info
  const unownedProbeCall = env.calcCalls.find(p => p.avatar_id === CATALOG_PROBES[2]);
  assert.ok(unownedProbeCall.weapon_info && unownedProbeCall.weapon_info.weapon_id > 0);
  const teaserCall = env.calcCalls.find(p => p.avatar_id === 1999);
  assert.equal(teaserCall.is_teaser, true);
  assert.equal(teaserCall.weapon_info, undefined);
  // 3) 阶段 2 仅补读未知新角色 1999 的详情，不对已知探针重复发 batch_avatar_detail_v2
  assert.deepEqual(env.detailCalls, [[CATALOG_PROBES[0], CATALOG_PROBES[1], 1141], [1999]]);
  // 4) selected_avatar_ids 仍完整包含全部已拥有角色
  assert.deepEqual(snap.selected_avatar_ids, [CATALOG_PROBES[0], CATALOG_PROBES[1], 1141]);
  assert.deepEqual(snap.avatars.find(a => a.avatar_id === 1999).recommended_skills, { 1: 12, 5: 7 });
  assert.match(status, /全游库存/);
});

test('部分探针名单与缺少特性音擎时不得宣称全游库存：缺失探针自动退回普通模式，缺音擎标为部分完成', async () => {
  // 场景 A：名单缺失大部分探针 -> 退回普通模式，照常采集全部已拥有角色（不跳过 1141）
  const partialList = [
    { avatar: { id: CATALOG_PROBES[0], name_mi18n: '安比', rarity: 'A', element_type: 203, avatar_profession: 2 }, unlocked: true },
    { avatar: { id: 1141, name_mi18n: '莱卡恩', rarity: 'S', element_type: 202, avatar_profession: 2 }, unlocked: true },
  ];
  const envPartial = runCatalogScenario({ list: partialList, weapons: [] });
  await envPartial.elements.get('#stb-collect-btn').click();
  assert.deepEqual(envPartial.calcCalls.map(p => p.avatar_id), [CATALOG_PROBES[0], 1141]);
  assert.doesNotMatch(envPartial.elements.get('#stb-status-text').textContent, /全游库存/);

  // 场景 B：18 探针齐全，但 item_list 缺失特性 7（锋御）音擎 -> 标记部分完成并提示缺失特性，不宣称全游库存
  const fullProbeList = CATALOG_PROBES.map((id, idx) => ({
    avatar: {
      id,
      name_mi18n: `探针${id}`,
      rarity: 'S',
      element_type: 200 + (idx % 6),
      avatar_profession: (idx % 7) + 1,
    },
    unlocked: idx === 0,
  }));
  const weaponsMissingProf7 = [1, 2, 3, 4, 5, 6].map(p => ({
    id: 14000 + p, name: `特性${p}音擎`, rarity: 'S', profession: p, user_weapon_info: [],
  }));
  const envMissingWp = runCatalogScenario({ list: fullProbeList, weapons: weaponsMissingProf7 });
  await envMissingWp.elements.get('#stb-collect-btn').click();
  const statusMissingWp = envMissingWp.elements.get('#stb-status-text').textContent;
  assert.match(statusMissingWp, /缺少「锋御」音擎探针/);
  assert.doesNotMatch(statusMissingWp, /全游库存/);
  assert.match(envMissingWp.elements.get('#stb-pipeline-pct').textContent, /部分完成/);

  // 场景 C：即便某个探针角色被标为 is_teaser: true 且 unlocked: true，也必须退出探针模式且绝不附带 weapon_info 或宣称全游库存
  const ownedTeaserProbeList = CATALOG_PROBES.map((id, idx) => ({
    avatar: {
      id,
      name_mi18n: `探针${id}`,
      rarity: 'S',
      element_type: 200 + (idx % 6),
      avatar_profession: (idx % 7) + 1,
      signature_weapon_id: 14000 + ((idx % 7) + 1),
    },
    unlocked: idx === 0,
    is_teaser: idx === 0,
  }));
  const allWeapons = [1, 2, 3, 4, 5, 6, 7].map(p => ({
    id: 14000 + p, name: `特性${p}音擎`, rarity: 'S', profession: p, user_weapon_info: [],
  }));
  const envOwnedTeaser = runCatalogScenario({ list: ownedTeaserProbeList, weapons: allWeapons });
  await envOwnedTeaser.elements.get('#stb-collect-btn').click();
  // 退出探针模式后仅采集已拥有的第 1 位，且因 is_teaser=true 绝不带 weapon_info、不宣称全游库存
  assert.deepEqual(envOwnedTeaser.calcCalls.map(p => p.avatar_id), [CATALOG_PROBES[0]]);
  assert.equal(envOwnedTeaser.calcCalls[0].is_teaser, true);
  assert.equal(envOwnedTeaser.calcCalls[0].weapon_info, undefined);
  assert.doesNotMatch(envOwnedTeaser.elements.get('#stb-status-text').textContent, /全游库存/);
});

test('阶段 2 补读推荐详情遇到 HTTP 429 或风控时立即中止阶段 2，不再发送 avatar_calc', async () => {
  const list = [
    { avatar: { id: 101, name_mi18n: '已有' }, unlocked: true },
    { avatar: { id: 103, name_mi18n: '未拥有', rarity: 'S' }, unlocked: false },
  ];
  const env = runCatalogScenario({
    list,
    weapons: [],
    onFetch(url, init) {
      if (url.includes('batch_avatar_detail_v2')) {
        const reqIds = JSON.parse(init.body).avatar_list.map(x => x.avatar_id);
        if (reqIds.includes(103)) {
          return { ok: false, status: 429, json: async () => ({}) };
        }
      }
      return null;
    },
  });
  await env.elements.get('#stb-roster-btn').click();
  env.elements.get('#stb-zzz-list').change({ target: { dataset: { extraId: '103' }, checked: true } });
  await env.elements.get('#stb-collect-btn').click();
  assert.equal(env.calcCalls.length, 0);
  assert.equal(env.window.__stbLastSnapshotJson, '');
  assert.match(env.elements.get('#stb-status-text').textContent, /HTTP 429/);
});

test('阶段 1 读练度与阶段 2 avatar_calc 期间切换账号均立即中止并刷新新账号名单，不混入跨号快照', async () => {
  // 场景 A：阶段 1 批量详情期间切号 -> 停止串联，不进入阶段 2，并刷新为新账号名单
  let switchedInStage1 = false;
  const listStage1 = [
    { avatar: { id: 101, name_mi18n: '旧号角色' }, unlocked: true },
    { avatar: { id: 103, name_mi18n: '未拥有' }, unlocked: false },
  ];
  const env1 = runCatalogScenario({
    list: listStage1,
    weapons: [],
    onFetch(url, _init, role) {
      if (url.includes('batch_avatar_detail_v2') && !switchedInStage1) {
        switchedInStage1 = true;
        role.game_uid = '99999999';
      }
      return null;
    },
  });
  await env1.elements.get('#stb-collect-btn').click();
  assert.equal(env1.calcCalls.length, 0);
  assert.equal(env1.window.__stbLastSnapshotJson, '');
  assert.match(env1.elements.get('#stb-status-text').textContent, /账号或区服已变更/);
  assert.match(env1.elements.get('#stb-role-pill').textContent, /9999/);

  // 场景 B：阶段 2 avatar_calc 期间切号 -> 丢弃本次返回不生成混合快照，并刷新为新账号名单
  let switchedInCalc = false;
  const env2 = runCatalogScenario({
    list: listStage1,
    weapons: [],
    onFetch(url, _init, role) {
      if (url.includes('avatar_calc') && !switchedInCalc) {
        switchedInCalc = true;
        role.game_uid = '88888888';
      }
      return null;
    },
  });
  await env2.elements.get('#stb-collect-btn').click();
  assert.equal(env2.window.__stbLastSnapshotJson, '');
  assert.match(env2.elements.get('#stb-status-text').textContent, /账号或区服已变更/);
  assert.match(env2.elements.get('#stb-role-pill').textContent, /8888/);
});

test('Esc 键可收起面板且 FAB 状态点随采集中、就绪与重新读名单正确同步与复位', async () => {
  const elements = new Map();
  const docListeners = new Map();
  function makeElement() {
    const classes = new Set();
    return {
      value: '', dataset: {}, style: {}, textContent: '', innerHTML: '',
      classList: {
        add(...names) { names.forEach(n => classes.add(n)); },
        remove(...names) { names.forEach(n => classes.delete(n)); },
        toggle(name, force) {
          const on = force === undefined ? !classes.has(name) : Boolean(force);
          if (on) classes.add(name);
          else classes.delete(name);
        },
        contains: name => classes.has(name),
      },
      addEventListener(event, callback) { this[event] = callback; },
      children: [],
      appendChild(child) {
        this.children.push(child);
        if (child.id) elements.set(`#${child.id}`, child);
      },
      setAttribute() {}, querySelectorAll() { return []; },
      querySelector(selector) {
        if (!elements.has(selector)) elements.set(selector, makeElement());
        return elements.get(selector);
      },
    };
  }
  const role = { game_uid: '12345678', region: 'prod_gf_cn' };
  const list = [{ avatar: { id: 101, name_mi18n: '测试角色' }, unlocked: true }];
  let sawRunningFab = false;
  const window = {
    XMLHttpRequest: class {},
    async fetch(url) {
      if (url.includes('avatar_calc')) {
        const fab = elements.get('#stb-zzz-fab');
        sawRunningFab = fab.classList.contains('is-running') && !fab.classList.contains('is-ready');
      }
      let data = {};
      if (url.includes('avatar_basic_list')) data = { list };
      else if (url.includes('batch_avatar_detail_v2')) data = { list };
      else if (url.includes('item_list')) data = { weapon: [] };
      else {
        data = {
          user_owns_materials: { 10: 100 },
          skill_consume: [
            { id: 20, name: '高维数据：测试', cnt: 60 },
            { id: 30, name: '测试周本', cnt: 9 },
          ],
        };
      }
      return { ok: true, json: async () => ({ retcode: 0, data }) };
    },
  };
  runInNewContext(script, {
    window, location: { hostname: 'act.mihoyo.com' }, AbortController,
    document: {
      cookie: '', head: makeElement(), body: makeElement(), getElementById() { return null; },
      createElement: makeElement, createDocumentFragment: makeElement,
      addEventListener(event, cb) { docListeners.set(event, cb); },
    },
    localStorage: {
      getItem: key => key.startsWith('@me/') ? JSON.stringify(role) : null,
      setItem() {}, removeItem() {},
    },
    setTimeout(callback, delay) { if (delay < 15000) callback(); }, clearTimeout() {},
  });

  const fab = elements.get('#stb-zzz-fab');
  const panel = elements.get('#stb-zzz-panel');
  const fabLabel = elements.get('#stb-fab-label');

  // 1) 点击 FAB 打开面板，按 Esc 收起
  fab.click();
  assert.equal(panel.classList.contains('open'), true);
  docListeners.get('keydown')({ key: 'Escape' });
  assert.equal(panel.classList.contains('open'), false);

  // 2) 采集中 FAB 进入 is-running，完成后切到 is-ready（「快照已就绪」）
  await elements.get('#stb-collect-btn').click();
  assert.equal(sawRunningFab, true);
  assert.equal(fab.classList.contains('is-running'), false);
  assert.equal(fab.classList.contains('is-ready'), true);
  assert.equal(fabLabel.textContent, '快照已就绪');

  // 3) 重新读取名单清空旧快照后，FAB 复位为待开始态
  await elements.get('#stb-roster-btn').click();
  assert.equal(fab.classList.contains('is-running'), false);
  assert.equal(fab.classList.contains('is-ready'), false);
  assert.equal(fabLabel.textContent, '自动配队采集');
});

test('采集范围可切换：跳过已达标仅采未达标并补探缺失家族，切换后旧快照失效，选择写入本地存储', async () => {
  const allProbes = CATALOG_PROBES.map((id, idx) => ({
    avatar: { id, name_mi18n: `探针${id}`, rarity: 'S', element_type: 200 + (idx % 6), avatar_profession: (idx % 7) + 1 },
    unlocked: true,
  }));
  const list = [
    ...allProbes,
    { avatar: { id: 1141, name_mi18n: '满练老人', rarity: 'S', element_type: 202, avatar_profession: 2 }, unlocked: true },
    { avatar: { id: 1091, name_mi18n: '满练新锐', rarity: 'S', element_type: 203, avatar_profession: 3 }, unlocked: true },
  ];
  const weapons = [1, 2, 3, 4, 5, 6, 7].map(p => ({
    id: 14000 + p, name: `特性${p}音擎`, rarity: 'S', profession: p, user_weapon_info: [],
  }));
  const detailById = {};
  for (const [idx, id] of CATALOG_PROBES.entries()) {
    detailById[id] = { avatar: { level: idx < 2 ? 50 : 60, skills: [{ skill_type: 5, level: 7 }] } };
  }
  detailById[1141] = { avatar: { level: 60, skills: [{ skill_type: 5, level: 7 }] } };
  detailById[1091] = { avatar: { level: 60, skills: [{ skill_type: 5, level: 7 }] } };

  const storage = new Map();
  const env = runCatalogScenario({ list, weapons, detailById, storage });
  await env.elements.get('#stb-collect-btn').click();
  const allIds = env.calcCalls.map(p => p.avatar_id);
  assert.equal(allIds.length, 20);
  assert.ok(allIds.includes(1141) && allIds.includes(1091));
  assert.ok(env.window.__stbLastSnapshotJson);

  // 切换到「跳过已达标」：未达标 2 位（等级 50 的两位探针）保留，满练的 1141/1091 跳过
  env.elements.get('#stb-scope-group').click({ target: { closest: () => ({ dataset: { scope: 'unmaxed' } }) } });
  assert.equal(storage.get('stb:zzz:collect-scope:v1'), 'unmaxed');
  assert.equal(env.window.__stbLastSnapshotJson, '');
  assert.equal(env.elements.get('#stb-copy-btn').disabled, true);
  const detail = env.elements.get('#stb-stage2-detail').textContent;
  assert.match(detail, /未达标 2 位/);
  assert.match(detail, /跳过已达标 2 位/);

  // 之前已全量采过 20 位，切换后再次采集全命中缓存，不重复请求
  await env.elements.get('#stb-collect-btn').click();
  assert.equal(env.calcCalls.length, 20);
  const snap = JSON.parse(env.window.__stbLastSnapshotJson);
  assert.ok(!Object.keys(snap.avatar_materials).includes('1141'));
  assert.ok(!Object.keys(snap.avatar_materials).includes('1091'));
  assert.equal(snap.selected_avatar_ids.length, 20);
});

test('跳过已达标模式：仅采集未达标代理人并按需补探，已达标角色零请求；刷新后恢复上次范围', async () => {
  const allProbes = CATALOG_PROBES.map((id, idx) => ({
    avatar: { id, name_mi18n: `探针${id}`, rarity: 'S', element_type: 200 + (idx % 6), avatar_profession: (idx % 7) + 1 },
    unlocked: true,
  }));
  const list = [
    ...allProbes,
    { avatar: { id: 1141, name_mi18n: '满练老人', rarity: 'S', element_type: 202, avatar_profession: 2 }, unlocked: true },
    { avatar: { id: 1091, name_mi18n: '满练新锐', rarity: 'S', element_type: 203, avatar_profession: 3 }, unlocked: true },
  ];
  const weapons = [1, 2, 3, 4, 5, 6, 7].map(p => ({
    id: 14000 + p, name: `特性${p}音擎`, rarity: 'S', profession: p, user_weapon_info: [],
  }));
  const detailById = {};
  for (const [idx, id] of CATALOG_PROBES.entries()) {
    detailById[id] = { avatar: { level: idx < 2 ? 50 : 60, skills: [{ skill_type: 5, level: 7 }] } };
  }
  detailById[1141] = { avatar: { level: 60, skills: [{ skill_type: 5, level: 7 }] } };
  detailById[1091] = { avatar: { level: 60, skills: [{ skill_type: 5, level: 7 }] } };

  const env = runCatalogScenario({
    list, weapons, detailById, storage: new Map([['stb:zzz:collect-scope:v1', 'unmaxed']]),
  });
  await env.elements.get('#stb-collect-btn').click();
  const ids = env.calcCalls.map(p => p.avatar_id);
  assert.ok(ids.includes(CATALOG_PROBES[0]) && ids.includes(CATALOG_PROBES[1]));
  assert.ok(!ids.includes(1141));
  assert.ok(!ids.includes(1091));
  assert.ok(ids.length >= 18, `应补齐全部材料家族，实际 ${ids.length}`);
  assert.equal(new Set(ids).size, ids.length);
  const snap = JSON.parse(env.window.__stbLastSnapshotJson);
  assert.ok(!Object.keys(snap.avatar_materials).includes('1141'));
  assert.ok(snap.selected_avatar_ids.includes(1141));
  assert.match(env.elements.get('#stb-status-text').textContent, /全游库存/);
});

test('导出已装备驱动盘：仅已解锁非预告、空盘与未采集分开、异常数据省略、非白名单字段丢弃', async () => {
  const equip = [
    {
      id: 2, name: '二号盘', level: 15, equipment_type: 2, rarity: 'S',
      equip_suit: { name: '甲' }, main_properties: [{ property_name: '生命值', base: '2200' }],
      properties: [{ property_name: '暴击率', base: '7.2%', add: 2 }], unknown: '不应保留',
    },
    { id: 1, name: '一号盘', level: 0, equipment_type: 1, rarity: 'A', equip_suit: { name: '乙' }, main_properties: [], properties: [] },
  ];
  const ui = setup(0, { detailById: { 101: { equip }, 102: { equip } } });
  const { snapshot } = await ui.collect();
  const owned = snapshot.avatars.find(a => a.avatar_id === 101);
  assert.equal(owned.drive_discs.length, 2);
  assert.deepEqual(owned.drive_discs.map(d => d.equipment_type), [1, 2]);
  assert.deepEqual(owned.drive_discs[1], {
    id: 2, name: '二号盘', equipment_type: 2, rarity: 'S', level: 15,
    equip_suit: { name: '甲' }, main_properties: [{ property_name: '生命值', base: '2200', level: 0 }],
    properties: [{ property_name: '暴击率', base: '7.2%', level: 2 }],
  });
  assert.ok(!JSON.stringify(snapshot).includes('不应保留'));
  // 未解锁/预告角色即使详情带 equip 也不导出
  assert.ok(!('drive_discs' in snapshot.avatars.find(a => a.avatar_id === 102)));
  assert.ok(!('drive_discs' in snapshot.avatars.find(a => a.avatar_id === 103)));

  // 已解锁角色：确认空盘保留 []，未提供 equip 则省略字段；预告即使 equip 有效也不导出
  const ui2 = setup(0, {
    acquired: true,
    detailById: { 101: { equip: [] }, 102: { equip } },
  });
  const snap2 = (await ui2.collect()).snapshot;
  assert.deepEqual(snap2.avatars.find(a => a.avatar_id === 101).drive_discs, []);
  assert.deepEqual(snap2.avatars.find(a => a.avatar_id === 102).drive_discs.map(d => d.equipment_type), [1, 2]);

  // 缺 equip 字段（未采集）与异常数据：均省略 drive_discs，避免写入脏数据
  for (const bad of [
    undefined,
    {},
    'bad',
    [{ id: 1, name: '盘', level: 15, equipment_type: 1 }, { id: 2, name: '盘', level: 15, equipment_type: 1 }],
    [{ id: 1, name: '盘', level: 16, equipment_type: 1 }],
    [{ id: 1, name: '', level: 15, equipment_type: 1 }],
    Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: `盘${i + 1}`, level: 15, equipment_type: (i % 6) + 1 })),
  ]) {
    const uiBad = setup(0, { detailById: bad === undefined ? {} : { 101: { equip: bad } } });
    const snapBad = (await uiBad.collect()).snapshot;
    assert.ok(!('drive_discs' in snapBad.avatars.find(a => a.avatar_id === 101)), JSON.stringify(bad));
  }

  // 空盘位占位对象（仅含 equipment_type 或空对象）不当作异常盘
  const uiEmpty = setup(0, {
    detailById: { 101: { equip: [{}, null, { equipment_type: 3 }, equip[1]] } },
  });
  const snapEmpty = (await uiEmpty.collect()).snapshot;
  assert.deepEqual(
    snapEmpty.avatars.find(a => a.avatar_id === 101).drive_discs.map(d => d.equipment_type),
    [1],
  );
});

test('顶栏展示的采集脚本版本与 @version 元数据及 GM_info 一致', () => {
  const version = script.match(/@version\s+(\S+)/)[1];
  assert.ok(setup().panel.innerHTML.includes(`title="采集脚本版本">v${version}</span>`));
  const managed = setup(0, { scriptInfo: { script: { version: '9.8.7' } } });
  assert.ok(managed.panel.innerHTML.includes('title="采集脚本版本">v9.8.7</span>'));
});

test('与原版采集器隔离：DOM 命名空间与存储键互不冲突，悬浮按钮位置与图标可区分', () => {
  // 不占用原版的 od- 命名空间，允许两个脚本同时启用
  assert.ok(!/(?<![A-Za-z0-9])od-/.test(script.replace(/zzzod-plugin/g, '')));
  assert.ok(script.includes("document.getElementById('stb-zzz-fab')"));
  assert.ok(!script.includes('__odLastSnapshotJson'));
  assert.ok(script.includes("'stb:zzz:collect-scope:v1'"));
  assert.ok(script.includes('`stb:zzz:extra-avatars:v1:${'));
  // 悬浮按钮：青色队形图标，位于原版金色按钮上方
  assert.ok(script.includes('${ICONS.team}<span id="stb-fab-label">自动配队采集</span>'));
  assert.ok(script.includes('bottom: 74px;'));
  assert.ok(script.includes('color: #7fe3ff;'));
  const ui = setup();
  const label = ui.get('#stb-fab-label');
  assert.equal(label.textContent, '自动配队采集');
});
