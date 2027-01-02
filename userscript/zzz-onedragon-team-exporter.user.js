// ==UserScript==
// @name         绝区零 OneDragon 自动配队采集器（养成与驱动盘）
// @namespace    local.onedragon.smart-team-builder
// @version      1.3.1
// @description  在绝区零官方养成指南页采集个人代理人练度、官网推荐方案、音擎仓库、实时背包库存与已装备驱动盘；支持「全部已拥有 / 跳过已达标」两种采集范围，以最小覆盖探针快速扫全游库存并自动补采新版本未收录角色，生成 cultivate_snapshot_v1 JSON 供 OneDragon「自动配队」（也可供「养成材料规划」）导入（纯本地复制，无端口监听，不导出 Cookie）。
// @noframes
// @author       lonelyman0108
// @license      MIT
// @homepageURL  https://github.com/wr516516/zzzod-plugin-smart-team-builder
// @match        https://act.mihoyo.com/zzz/gt/character-builder-h/*
// @match        https://act.hoyolab.com/zzz/gt/character-builder-h/*
// @run-at       document-start
// @grant        GM_setClipboard
// @grant        unsafeWindow
// ==/UserScript==

/*
原作者为 lonelyman0108，原脚本为「绝区零 OneDragon 养成材料快照采集器」v0.6.0。
原项目 https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner
原脚本 https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner/blob/v0.6.0/userscript/zzz-onedragon-cultivate-exporter.user.js
本仓库在原版基础上增加了采集范围切换（全部已拥有/跳过已达标）与已装备驱动盘及主副词条的导出，并在采集前后核对账号和区服。

MIT License

Copyright (c) 2026 lonelyman0108

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/

(function () {
  'use strict';

  const SCHEMA_VERSION = 'cultivate_snapshot_v1';
  const SCRIPT_VERSION = (typeof GM_info !== 'undefined' && GM_info?.script?.version) || '1.3.1';
  // @catalog-start (由 scripts/sync_game_catalog.py 自动同步，请勿手工改写)
  const CATALOG_PROBE_IDS = [1011, 1041, 1051, 1071, 1331, 1491, 1561, 1601, 1101, 1371, 1511, 1611, 1021, 1081, 1261, 1361, 1401, 1581];
  const CATALOG_KNOWN_IDS = new Set([1011, 1021, 1031, 1041, 1051, 1061, 1071, 1081, 1091, 1101, 1111, 1121, 1131, 1141, 1151, 1161, 1171, 1181, 1191, 1201, 1211, 1221, 1241, 1251, 1261, 1271, 1281, 1291, 1301, 1311, 1321, 1331, 1341, 1351, 1361, 1371, 1381, 1391, 1401, 1411, 1421, 1431, 1441, 1451, 1461, 1471, 1481, 1491, 1501, 1511, 1521, 1531, 1541, 1551, 1561, 1571, 1581, 1591, 1601, 1611, 1621, 1631, 1641, 1651, 1661, 1671]);
  const CATALOG_FAMILIES = {"1011":[203,2,"高维数据：凶刑讣告","腥风之握"],"1021":[200,1,"高维数据：殷红震慑","腥风之握"],"1031":[205,4,"高维数据：凶刑讣告","腥风之握"],"1041":[201,1,"高维数据：毁荡突进","终幕舞鞋"],"1051":[202,6,"高维数据：蚀梦残铁","秽红晶刺"],"1061":[200,1,"高维数据：殷红震慑","终幕舞鞋"],"1071":[200,5,"高维数据：潜袭魅影","猩红引擎"],"1081":[200,1,"高维数据：追袭骸影","腥风之握"],"1091":[202,3,"高维数据：游鳞雷动","狂信之塑"],"1101":[201,2,"高维数据：钢铁恶意","活态驱动"],"1111":[203,1,"高维数据：毁荡突进","活态驱动"],"1121":[201,5,"高维数据：钢铁恶意","活态驱动"],"1131":[202,4,"高维数据：凶刑讣告","终幕舞鞋"],"1141":[202,2,"高维数据：追袭骸影","终幕舞鞋"],"1151":[201,4,"高维数据：钢铁恶意","腥风之握"],"1161":[201,2,"高维数据：殷红震慑","猩红引擎"],"1171":[201,3,"高维数据：潜袭魅影","猩红引擎"],"1181":[203,3,"高维数据：毁荡突进","活态驱动"],"1191":[202,1,"高维数据：凶刑讣告","腥风之握"],"1201":[203,1,"高维数据：游鳞雷动","狂信之塑"],"1211":[203,4,"高维数据：毁荡突进","终幕舞鞋"],"1221":[203,3,"高维数据：毁荡突进","活态驱动"],"1241":[205,1,"高维数据：追袭骸影","活态驱动"],"1251":[203,2,"高维数据：追袭骸影","活态驱动"],"1261":[200,3,"高维数据：拳坠如陨","腥风之握"],"1271":[203,5,"高维数据：拳坠如陨","活态驱动"],"1281":[200,3,"高维数据：殷红震慑","终幕舞鞋"],"1291":[202,1,"高维数据：凶刑讣告","终幕舞鞋"],"1301":[201,1,"高维数据：鞘翅秽种","猩红引擎"],"1311":[205,4,"高维数据：游鳞雷动","终幕舞鞋"],"1321":[201,1,"高维数据：钢铁恶意","猩红引擎"],"1331":[205,3,"高维数据：游鳞雷动","狂信之塑"],"1341":[202,5,"高维数据：淬刺蚀芯","浊纹晶质"],"1351":[200,2,"高维数据：潜袭魅影","猩红引擎"],"1361":[203,2,"高维数据：索命切割","腥风之握"],"1371":[205,6,"高维数据：鞘翅秽种","塑炼遗蜕"],"1381":[203,1,"高维数据：索命切割","活态驱动"],"1391":[201,2,"高维数据：鞘翅秽种","塑炼遗蜕"],"1401":[200,3,"高维数据：诡运毒锋","狂信之塑"],"1411":[200,4,"高维数据：诡运毒锋","狂信之塑"],"1421":[200,5,"高维数据：鞘翅秽种","塑炼遗蜕"],"1431":[200,1,"高维数据：淬刺蚀芯","浊纹晶质"],"1441":[201,6,"高维数据：蚀梦残铁","秽红晶刺"],"1451":[205,4,"高维数据：蚀梦残铁","秽红晶刺"],"1461":[203,1,"高维数据：索命切割","塑炼遗蜕"],"1471":[201,6,"高维数据：鞘翅秽种","秽红晶刺"],"1481":[200,2,"高维数据：潜袭魅影","塑炼遗蜕"],"1491":[200,4,"高维数据：喋血秽羽","浊纹晶质"],"1501":[205,3,"高维数据：拳坠如陨","浊纹晶质"],"1511":[205,2,"高维数据：淬刺蚀芯","吮髓之棘"],"1521":[203,1,"高维数据：喋血秽羽","塑炼遗蜕"],"1531":[200,6,"高维数据：喋血秽羽","浊纹晶质"],"1541":[202,3,"高维数据：诡运毒锋","吮髓之棘"],"1551":[205,1,"高维数据：深蚀回路","刻命残蜕"],"1561":[204,3,"高维数据：深蚀回路","刻命残蜕"],"1571":[201,2,"高维数据：深蚀回路","刻命残蜕"],"1581":[300,3,"高维数据：深蚀回路","刻命残蜕"],"1591":[202,1,"高维数据：蚀梦残铁","秽红晶刺"],"1601":[201,7,"高维数据：劣梦残纱","劫日凶刃"],"1611":[203,7,"高维数据：拟造核心","赝造离核"],"1621":[204,2,"高维数据：拟造核心","赝造离核"],"1631":[204,1,"高维数据：拟造核心","刻命残蜕"],"1641":[201,3,"高维数据：喋血秽羽","赝造离核"],"1651":[203,3,"高维数据：诡运毒锋","吮髓之棘"],"1661":[205,5,"高维数据：劣梦残纱","劫日凶刃"],"1671":[204,4,"高维数据：淬刺蚀芯","浊纹晶质"]};
  // @catalog-end
  const PAGE_WIN = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const IS_GLOBAL = location.hostname.includes('hoyolab.com');
  const API_HOST_LIST = IS_GLOBAL ? 'sg-act-public-api.hoyolab.com' : 'act-api-takumi.mihoyo.com';
  const API_HOST_CALC = IS_GLOBAL ? 'sg-act-public-api.hoyolab.com' : 'act-api-takumi.mihoyo.com';
  const ROLE_API_URL = IS_GLOBAL
    ? 'https://api-account-os.hoyolab.com/binding/api/getUserGameRolesByCookieToken?game_biz=nap_global'
    : 'https://api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie?game_biz=nap_cn';

  const CORE_LABELS = { 1: '0', 2: 'A', 3: 'B', 4: 'C', 5: 'D', 6: 'E', 7: 'F' };
  const NORMAL_SKILL_ITEMS = [
    { type: 0, short: '普', name: '普通攻击' },
    { type: 2, short: '闪', name: '闪避' },
    { type: 6, short: '支', name: '支援技' },
    { type: 1, short: '特', name: '特殊技' },
    { type: 3, short: '连', name: '连携技' },
  ];

  const ELEMENT_META = {
    200: { name: '物理', color: '#e3c07b' },
    201: { name: '火', color: '#ff7866' },
    202: { name: '冰', color: '#6dd8f8' },
    203: { name: '电', color: '#69a8ff' },
    204: { name: '风蚀', color: '#5ce3ad' },
    205: { name: '以太', color: '#d08cff' },
    300: { name: '流明', color: '#ffe380' },
  };

  const PROFESSION_LABELS = {
    1: '强攻',
    2: '击破',
    3: '异常',
    4: '支援',
    5: '防护',
    6: '命破',
    7: '锋御',
  };

  const ICONS = {
    logo: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    team: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    refresh: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
    collect: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M8 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4"/></svg>',
    search: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    sortDesc: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/></svg>',
    sortAsc: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="M11 12h4"/><path d="M11 16h7"/><path d="M11 20h10"/></svg>',
    copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    download: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
    stop: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="5" y="5" rx="2"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    clear: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>',
    spinner: '<svg class="stb-spin" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
    spinnerXs: '<svg class="stb-spin" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
    stepCheck: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    checkXs: '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    database: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/></svg>',
  };

  // 被动捕获官方页面自己发出的合法请求头与查询参数（只读观察，不干预原页面）
  const captured = {
    uid: '',
    region: '',
    headers: {},
    calcHeaders: {},
    basicList: null,
    itemList: null,
  };

  function rememberList(rawUrl, data) {
    const params = new URL(rawUrl, location.href).searchParams;
    const entry = { uid: params.get('uid'), region: params.get('region'), data };
    if (rawUrl.includes('avatar_basic_list')) captured.basicList = entry;
    if (rawUrl.includes('item_list')) captured.itemList = entry;
  }

  function captureFromUrlAndHeaders(rawUrl, headerObj) {
    try {
      const u = new URL(rawUrl, location.href);
      if (!u.pathname.includes('/event/nap_cultivate_tool/')) return;
      const uid = u.searchParams.get('uid');
      const region = u.searchParams.get('region');
      if (uid) captured.uid = uid;
      if (region) captured.region = region;

      const isCalc = u.pathname.includes('avatar_calc');
      const target = isCalc ? captured.calcHeaders : captured.headers;
      if (headerObj) {
        for (const [k, v] of Object.entries(headerObj)) {
          const lk = k.toLowerCase();
          if (lk.startsWith('x-rpc-') && v) {
            target[lk] = String(v);
            if (!captured.headers[lk]) captured.headers[lk] = String(v);
          }
        }
      }
    } catch (_) {
      // ignore invalid URL
    }
  }

  function extractHeadersMap(headersInit) {
    const out = {};
    if (!headersInit) return out;
    if (headersInit instanceof Headers) {
      headersInit.forEach((v, k) => { out[k] = v; });
    } else if (Array.isArray(headersInit)) {
      for (const [k, v] of headersInit) out[k] = v;
    } else if (typeof headersInit === 'object') {
      Object.assign(out, headersInit);
    }
    return out;
  }

  // Hook fetch（只读嗅探请求头和已拉取的列表，避免多余请求）
  const origFetch = PAGE_WIN.fetch;
  if (typeof origFetch === 'function') {
    PAGE_WIN.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const hdrs = extractHeadersMap((init && init.headers) || (input && input.headers));
      captureFromUrlAndHeaders(url, hdrs);
      const p = origFetch.apply(this, arguments);
      if (url.includes('/event/nap_cultivate_tool/user/avatar_basic_list') || url.includes('/event/nap_cultivate_tool/user/item_list')) {
        p.then((res) => {
          try {
            res.clone().json().then((body) => {
              if (body && body.retcode === 0 && body.data) {
                rememberList(url, body.data);
              }
            }).catch(() => {});
          } catch (_) {}
        }).catch(() => {});
      }
      return p;
    };
  }

  // Hook XMLHttpRequest（官方 H5 常用 axios/XHR）
  const origOpen = PAGE_WIN.XMLHttpRequest.prototype.open;
  const origSetHeader = PAGE_WIN.XMLHttpRequest.prototype.setRequestHeader;
  const origSend = PAGE_WIN.XMLHttpRequest.prototype.send;

  PAGE_WIN.XMLHttpRequest.prototype.open = function (_method, url) {
    this.__stbUrl = typeof url === 'string' ? url : String(url || '');
    this.__stbHeaders = {};
    return origOpen.apply(this, arguments);
  };
  PAGE_WIN.XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    if (this.__stbHeaders) this.__stbHeaders[k] = v;
    return origSetHeader.apply(this, arguments);
  };
  PAGE_WIN.XMLHttpRequest.prototype.send = function () {
    if (this.__stbUrl && this.__stbUrl.includes('/event/nap_cultivate_tool/')) {
      captureFromUrlAndHeaders(this.__stbUrl, this.__stbHeaders);
      this.addEventListener('load', () => {
        try {
          const body = JSON.parse(this.responseText);
          if (body && body.retcode === 0 && body.data) {
            rememberList(this.__stbUrl, body.data);
          }
        } catch (_) {}
      });
    }
    return origSend.apply(this, arguments);
  };

  // ─── 辅助工具 ──────────────────────────────────────────────

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function formatLocalIsoTimestamp(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const hours = pad(date.getHours());
    const minutes = pad(date.getMinutes());
    const seconds = pad(date.getSeconds());
    const offsetMin = -date.getTimezoneOffset();
    const sign = offsetMin >= 0 ? '+' : '-';
    const absMin = Math.abs(offsetMin);
    const offHours = pad(Math.floor(absMin / 60));
    const offMins = pad(absMin % 60);
    return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offHours}:${offMins}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readCookie(name) {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function stripMindscapeBonus(rawLv, rank) {
    const bonus = rank >= 5 ? 4 : (rank >= 3 ? 2 : 0);
    return Math.max(1, Math.min(12, Number(rawLv || 1) - bonus));
  }

  function requiredWeaponPromotes(level) {
    const lv = Math.max(0, Math.min(60, Number(level || 0)));
    return lv <= 10 ? 0 : Math.floor((lv - 1) / 10);
  }

  function weaponCapFromPromotes(promotes) {
    return Math.min(60, (Math.max(0, Number(promotes || 0)) + 1) * 10);
  }

  function avatarCapFromPromotes(promotes) {
    return Math.min(60, Math.max(1, Number(promotes || 1)) * 10);
  }

  // ─── 已装备驱动盘导出（仅保留展示与评分需要的字段） ───
  const discTextOf = (v) => (['number', 'string'].includes(typeof v) ? String(v).trim().slice(0, 80) : '');
  const discIntOf = (v) => (/^\d+$/.test(String(v)) && Number.isSafeInteger(+v) ? +v : 0);

  function discProps(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 8).map((p) => ({
      property_name: discTextOf(p?.property_name || p?.name),
      base: discTextOf(p?.base ?? p?.value),
      level: discIntOf(p?.add ?? p?.level),
    })).filter((p) => p.property_name);
  }

  // 与旧版 attachDiscs 语义一致：undefined 表示未采集或数据异常（JSON 中省略），[] 表示确认空盘。
  function readDriveDiscs(equip) {
    if (!Array.isArray(equip)) return undefined;
    try {
      const items = equip.filter((d) => d && typeof d === 'object' && !Array.isArray(d)
        && Object.keys(d).length && !(d.equipment_type && !d.id && !d.name && d.level == null));
      if (items.length > 6) return undefined;
      const seen = new Set();
      const discs = [];
      for (const d of items) {
        const slot = discIntOf(d.equipment_type);
        const levelText = String(d.level);
        if (!slot || slot > 6 || seen.has(slot) || !discTextOf(d.name)
            || !/^\d+$/.test(levelText) || +levelText > 15) return undefined;
        seen.add(slot);
        discs.push({
          id: discIntOf(d.id),
          name: discTextOf(d.name),
          equipment_type: slot,
          rarity: discTextOf(d.rarity),
          level: discIntOf(d.level),
          equip_suit: { name: discTextOf(d.equip_suit?.name) },
          main_properties: discProps(d.main_properties),
          properties: discProps(d.properties),
        });
      }
      return discs.sort((a, b) => a.equipment_type - b.equipment_type);
    } catch {
      return undefined;
    }
  }

  function resolveEquippedWeaponDetail(eq, weaponMap) {
    if (!eq) return null;
    const wid = Number(eq.weapon_id || 0);
    const lv = Number(eq.level || 0);
    const catalog = wid ? weaponMap.get(wid) : null;
    const ownedList = (catalog && Array.isArray(catalog.owned)) ? catalog.owned : [];
    const matches = ownedList.filter((o) => Number(o.level) === lv);
    const promotes = matches.length > 0
      ? Math.max(...matches.map((o) => Number(o.promotes || 0)))
      : requiredWeaponPromotes(lv);
    const cap = weaponCapFromPromotes(promotes);
    const lvText = lv >= 60 ? 'Lv.60' : `Lv.${lv}/${cap}`;
    return {
      name: eq.name || (catalog && catalog.name) || `#${wid}`,
      level: lv,
      promotes,
      cap,
      maxed: lv >= 60,
      lvText,
      summary: `${eq.name || (catalog && catalog.name) || `#${wid}`} ${lvText}`,
    };
  }

  function resolveSignatureStatus(av, weaponMap) {
    const sigId = Number(av.signature_weapon_id || 0);
    const sigInfo = sigId ? weaponMap.get(sigId) : null;
    const eq = av.equipped_weapon || null;
    const eqDetail = resolveEquippedWeaponDetail(eq, weaponMap);
    const sigOwnedList = (sigInfo && Array.isArray(sigInfo.owned)) ? sigInfo.owned : [];
    const sigEquipped = Boolean(eq && sigId && Number(eq.weapon_id) === sigId);
    const sigOwned = sigEquipped || sigOwnedList.length > 0;

    if (sigEquipped && eqDetail) {
      return {
        kind: 'equipped_sig',
        sigOwned: true,
        sigName: eqDetail.name || (sigInfo && sigInfo.name) || '',
        level: eqDetail.level,
        promotes: eqDetail.promotes,
        cap: eqDetail.cap,
        lvText: eqDetail.lvText,
        maxed: eqDetail.maxed,
        eqDetail,
      };
    }

    if (sigOwned && sigOwnedList.length > 0) {
      const best = sigOwnedList.reduce((acc, cur) => {
        if (!acc) return cur;
        if (Number(cur.level) !== Number(acc.level)) {
          return Number(cur.level) > Number(acc.level) ? cur : acc;
        }
        return Number(cur.promotes) > Number(acc.promotes) ? cur : acc;
      }, null);
      const lv = Number((best && best.level) || 0);
      const promotes = Number((best && best.promotes) || 0);
      const cap = weaponCapFromPromotes(promotes);
      return {
        kind: 'owned_unequipped_sig',
        sigOwned: true,
        sigName: (sigInfo && sigInfo.name) || `#${sigId}`,
        level: lv,
        promotes,
        cap,
        lvText: lv >= 60 ? 'Lv.60' : `Lv.${lv}/${cap}`,
        maxed: lv >= 60,
        eqDetail,
      };
    }

    return {
      kind: 'missing_sig',
      sigOwned: false,
      sigName: (sigInfo && sigInfo.name) || '',
      level: eqDetail ? eqDetail.level : 0,
      promotes: eqDetail ? eqDetail.promotes : 0,
      cap: eqDetail ? eqDetail.cap : 10,
      lvText: eqDetail ? eqDetail.lvText : '',
      maxed: false,
      eqDetail,
    };
  }

  function isAgentUnmaxed(av, weaponMap) {
    if (!av.unlocked) return false;
    if (av.level < 60) return true;
    if (((av.skills && av.skills[5]) || 1) < 7) return true;
    const sigSt = resolveSignatureStatus(av, weaponMap);
    return sigSt.sigOwned && !sigSt.maxed;
  }

  function buildHeaders(forCalc) {
    const pageVer = captured.headers['x-rpc-page'] || 'v2.6.14_apps-h_#';
    const base = {
      'Accept': 'application/json, text/plain, */*',
      'x-rpc-cultivate_source': 'pc',
      'x-rpc-is_teaser': '1',
      'x-rpc-platform': '4',
      'x-rpc-page': pageVer,
      'x-rpc-lang': IS_GLOBAL ? (readCookie('mi18nLang') || 'zh-cn') : 'zh-cn',
      'x-rpc-geetest_ext': JSON.stringify({
        gameId: 8,
        page: pageVer,
        viewSource: 1,
        actionSource: 132,
      }),
      ...captured.headers,
      ...(forCalc ? captured.calcHeaders : {}),
    };
    const fp = base['x-rpc-device_fp'] || readCookie('DEVICEFP') || localStorage.getItem('fp') || '';
    if (fp) base['x-rpc-device_fp'] = fp;
    const devId = base['x-rpc-device_id'] || readCookie('_MHYUUID') || '';
    if (devId) base['x-rpc-device_id'] = devId;
    const lrsag = base['x-rpc-lrsag'] || readCookie('e_lrsag') || '';
    if (lrsag !== undefined) base['x-rpc-lrsag'] = lrsag;
    if (forCalc) base['Content-Type'] = 'application/json;charset=UTF-8';
    return base;
  }

  async function apiRequest(url, method = 'GET', body = null, forCalc = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const init = {
      method,
      credentials: 'include',
      headers: buildHeaders(forCalc),
      signal: controller.signal,
    };
    if (body !== null) {
      init.headers['Content-Type'] = 'application/json;charset=UTF-8';
      init.body = JSON.stringify(body);
    }
    try {
      const resp = await origFetch.call(PAGE_WIN, url, init);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} (${url})`);
      const json = await resp.json();
      if (json.retcode !== 0) {
        if (json.retcode === 10035 || json.retcode === 10041 || json.retcode === 1034) {
          throw new Error(`触发风控校验（retcode=${json.retcode}）：请在当前官方页面打开任意代理人详情完成加载后重试。`);
        }
        if (json.retcode === -100 || json.retcode === 10001 || json.retcode === -10001) {
          throw new Error(`登录状态已失效（retcode=${json.retcode}）：请在当前官方页面重新登录。`);
        }
        const error = new Error(`接口返回异常（retcode=${json.retcode}）：${json.message || '未知错误'}`);
        error.retcode = json.retcode;
        throw error;
      }
      return json.data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolveRole() {
    const roleInfo = { uid: captured.uid, region: captured.region, nickname: '', level: 0 };
    try {
      const bizKey = IS_GLOBAL ? 'nap_global' : 'nap_cn';
      const lsRaw = localStorage.getItem(`@me/account-role-roleInfo-${bizKey}-production`);
      if (lsRaw) {
        const parsed = JSON.parse(lsRaw);
        const r = (parsed && (parsed.data || parsed.role || parsed)) || {};
        if (r.game_uid) roleInfo.uid = String(r.game_uid);
        if (r.region) roleInfo.region = String(r.region);
        if (r.nickname) roleInfo.nickname = String(r.nickname);
        if (r.level) roleInfo.level = Number(r.level);
      }
    } catch (_) {
      // fallback to API
    }
    if (!roleInfo.uid || !roleInfo.region) {
      try {
        const resp = await origFetch.call(PAGE_WIN, ROLE_API_URL, {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        const json = await resp.json();
        if (json.retcode === 0 && json.data && Array.isArray(json.data.list) && json.data.list.length > 0) {
          const matched = json.data.list.find((r) => String(r.game_uid) === String(captured.uid)) || json.data.list[0];
          roleInfo.uid = String(matched.game_uid || roleInfo.uid);
          roleInfo.region = String(matched.region || roleInfo.region);
          roleInfo.nickname = String(matched.nickname || '');
          roleInfo.level = Number(matched.level || 0);
        }
      } catch (_) {
        // fallback to sniffed uid/region
      }
    }
    if (!roleInfo.uid || !roleInfo.region) {
      throw new Error('尚未识别到游戏 UID 与区服：请确认当前网页已登录绝区零账号，并打开任意代理人详情后重试。');
    }
    return roleInfo;
  }

  const VALID_SKILL_TYPES = new Set([0, 1, 2, 3, 5, 6]);

  function parseStrictInt(raw) {
    if (typeof raw === 'number') return Number.isInteger(raw) ? raw : NaN;
    if (typeof raw === 'string' && /^\s*-?\d+\s*$/.test(raw)) return Number.parseInt(raw, 10);
    return NaN;
  }

  function extractRecommendedPlan(detail) {
    if (!detail || typeof detail !== 'object') {
      return { recommended_skills: {}, recommended_plan_name: '' };
    }
    const plan = detail.plan && typeof detail.plan === 'object' ? detail.plan : null;
    const planSkills = plan && plan.item && Array.isArray(plan.item.skill) ? plan.item.skill : [];
    const fromPlan = {};
    for (const sk of planSkills) {
      if (!sk || typeof sk !== 'object') continue;
      const st = parseStrictInt(sk.skill_type);
      const lv = parseStrictInt(sk.level);
      if (!VALID_SKILL_TYPES.has(st) || !Number.isInteger(lv) || lv <= 0) continue;
      const cap = st === 5 ? 7 : 12;
      const clamped = Math.max(1, Math.min(cap, lv));
      fromPlan[st] = Math.max(fromPlan[st] || 0, clamped);
    }
    if (Object.keys(fromPlan).length > 0) {
      if (fromPlan[5] === undefined) fromPlan[5] = 7;
      return {
        recommended_skills: fromPlan,
        recommended_plan_name: String((plan && plan.name) || '').trim() || '官网养成方案',
      };
    }

    const upgrade = detail.avatar && detail.avatar.skill_upgrade;
    if (upgrade && typeof upgrade === 'object') {
      const fromUpgrade = {};
      const applyTier = (list, level) => {
        if (!Array.isArray(list)) return;
        for (const rawSt of list) {
          const st = parseStrictInt(rawSt);
          if (!VALID_SKILL_TYPES.has(st) || st === 5) continue;
          fromUpgrade[st] = Math.max(fromUpgrade[st] || 0, level);
        }
      };
      applyTier(upgrade.third, 7);
      applyTier(upgrade.second, 9);
      applyTier(upgrade.first, 12);
      if (Object.keys(fromUpgrade).length > 0) {
        fromUpgrade[5] = 7;
        return {
          recommended_skills: fromUpgrade,
          recommended_plan_name: '官方推荐加点',
        };
      }
    }
    return { recommended_skills: {}, recommended_plan_name: '' };
  }

  function avatarSummary(entry, detail) {
    const base = entry.avatar;
    const avatar = detail?.avatar || base;
    return {
      avatar_id: Number(base.id),
      name: String(avatar.name_mi18n || base.name_mi18n || `#${base.id}`),
      full_name: String(avatar.full_name_mi18n || base.full_name_mi18n || ''),
      rarity: String(avatar.rarity || base.rarity || ''),
      element_type: Number(avatar.element_type || base.element_type || 0),
      profession: Number(avatar.avatar_profession || base.avatar_profession || 0),
      unlocked: Boolean(entry.unlocked),
      is_teaser: Boolean(entry.is_teaser || base.is_teaser),
      level: Number(avatar.level || 0),
      promotes: Number(avatar.promotes || 1),
      rank: Number(avatar.rank || 0),
      signature_weapon_id: Number(avatar.signature_weapon_id || base.signature_weapon_id || 0),
    };
  }

  function classifyCoreMaterials(skillConsume) {
    let expertName = '';
    let expertId = 0;
    let weeklyName = '';
    let weeklyId = 0;
    for (const item of skillConsume || []) {
      const name = String(item.name || '').trim().replace(/:/g, '：');
      const id = Number(item.id || 0);
      const cnt = Number(item.cnt || 0);
      if (!name || id === 10 || name.includes('丁尼') || name.includes('芯片') || name.includes('仓鼠笼')) {
        continue;
      }
      if (name.startsWith('高维数据：') || cnt === 60) {
        expertName = name;
        expertId = id;
      } else if (cnt === 9 || (id > 0 && !expertName && cnt > 0 && cnt <= 15)) {
        if (cnt === 9 || !weeklyName) {
          weeklyName = name;
          weeklyId = id;
        }
      }
    }
    return { expert_name: expertName, expert_id: expertId, weekly_name: weeklyName, weekly_id: weeklyId };
  }

  async function copyToClipboard(text) {
    if (typeof GM_setClipboard === 'function') {
      GM_setClipboard(text, 'text');
      return true;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await Promise.race([
          navigator.clipboard.writeText(text),
          new Promise((_, rej) => setTimeout(() => rej(new Error('clipboard timeout')), 1500)),
        ]);
        return true;
      } catch (_) {
        // fallback below
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  function downloadJsonFile(text, filename) {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ─── 浮窗状态与 UI（方案 C：宽版左右双栏浮窗）────────────────

  function createMaterialCache() {
    return {
      query: '',
      inventory: {},
      itemNames: {},
      inventoryByName: {},
      avatarMaterials: {},
      completeIds: new Set(),
      extraDetailFetchedIds: new Set(),
      probedWeaponProfessions: new Set(),
    };
  }

  const MAX_CONSECUTIVE_FAILURES = 3;
  const COLLECT_SCOPE_KEY = 'stb:zzz:collect-scope:v1';

  const state = {
    extraKey: '',
    avatars: [],
    weapons: [],
    weaponMap: new Map(),
    hasReadOnce: false,
    rosterQuery: '',
    extraIds: new Set(),
    materialCache: createMaterialCache(),
    probeCount: 0,
    collectScope: 'all_owned', // all_owned（全部已拥有）| unmaxed（跳过已达标）
    filterMode: 'unlocked', // unlocked | S | A | unmaxed | locked
    sortAsc: false,         // false=等级降序, true=等级升序
    lockedSortAsc: false,
    running: false,
    abortRequested: false,
    stage1State: 'pending', // pending | active | done | stopped | error
    stage1Detail: '等待开始采集',
    stage2State: 'pending', // pending | active | done | stopped | error
    stage2Detail: '读取完成后自动执行，亦可先加选未拥有',
    progressPct: 0,
    progressText: '',
    probingAvatarId: 0,
    probedIds: new Set(),
    lastJson: '',
    lastMeta: null,         // { kb, avatars, inventory, mapped, partial }
    copiedOnce: false,
  };

  function injectUI() {
    if (document.getElementById('stb-zzz-fab')) return;

    const style = document.createElement('style');
    style.textContent = `
      #stb-zzz-fab, #stb-zzz-fab *,
      #stb-zzz-panel, #stb-zzz-panel * {
        box-sizing: border-box;
      }

      @keyframes stb-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes stb-pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.45; transform: scale(0.86); }
      }
      .stb-spin { animation: stb-spin 0.9s linear infinite; }

      #stb-zzz-fab {
        position: fixed;
        right: 16px;
        bottom: 74px;
        z-index: 99999;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: rgba(8, 34, 52, 0.95);
        backdrop-filter: blur(12px);
        color: #7fe3ff;
        border: 1px solid rgba(94, 203, 255, 0.56);
        border-radius: 999px;
        padding: 9px 16px;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.01em;
        cursor: pointer;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.54), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
      }
      #stb-zzz-fab:hover {
        background: rgba(10, 46, 70, 0.98);
        border-color: rgba(127, 227, 255, 0.9);
        transform: translateY(-1px);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.62);
      }
      .stb-fab-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        display: none;
        flex-shrink: 0;
      }
      #stb-zzz-fab.is-running .stb-fab-dot {
        display: inline-block;
        background: #7fe3ff;
        box-shadow: 0 0 8px rgba(127, 227, 255, 0.85);
        animation: stb-pulse 1.2s ease-in-out infinite;
      }
      #stb-zzz-fab.is-ready .stb-fab-dot {
        display: inline-block;
        background: #52d69a;
        box-shadow: 0 0 8px rgba(82, 214, 154, 0.75);
      }
      #stb-zzz-fab:focus-visible,
      #stb-zzz-panel button:focus-visible,
      #stb-zzz-panel input:focus-visible {
        outline: 2px solid #f3cc58;
        outline-offset: 2px;
      }

      /* ─── 宽版左右双栏主面板（绝区零炭黑玻璃质感） ─── */
      #stb-zzz-panel {
        position: fixed;
        right: 16px;
        bottom: 72px;
        width: min(904px, calc(100vw - 32px));
        height: min(616px, calc(100vh - 96px));
        z-index: 99999;
        color-scheme: dark;
        background: rgba(18, 20, 26, 0.96);
        backdrop-filter: blur(18px);
        color: #f1f4fa;
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 16px;
        box-shadow: 0 28px 68px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        display: none;
        flex-direction: column;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        font-size: 12px;
        line-height: 1.45;
      }
      #stb-zzz-panel.open { display: flex; }

      /* ─── 顶栏 ─── */
      .stb-header {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 16px;
        background: rgba(24, 27, 35, 0.94);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .stb-brand-icon {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        background: rgba(242, 201, 76, 0.14);
        border: 1px solid rgba(242, 201, 76, 0.38);
        color: #f3cc58;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .stb-title-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
        flex-wrap: wrap;
      }
      .stb-title {
        font-size: 14.5px;
        font-weight: 700;
        color: #f7f9fd;
        letter-spacing: 0.01em;
        white-space: nowrap;
      }
      .stb-ver-pill {
        font-size: 10px;
        font-weight: 700;
        color: #d8be70;
        background: rgba(242, 201, 76, 0.11);
        border: 1px solid rgba(242, 201, 76, 0.28);
        padding: 1px 6px;
        border-radius: 5px;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }
      .stb-role-pill {
        font-size: 11px;
        font-weight: 500;
        color: #a6b0c3;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.10);
        padding: 2px 9px;
        border-radius: 999px;
        white-space: nowrap;
        max-width: 260px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-role-pill.is-ready {
        color: #e4eaf6;
        border-color: rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08);
      }

      /* ─── 左右双栏工作区 ─── */
      .stb-workspace {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        overflow: hidden;
      }

      /* ─── 左栏：286px 紧凑控制区 ─── */
      .stb-sidebar {
        width: 286px;
        flex-shrink: 0;
        background: #14171e;
        border-right: 1px solid rgba(255, 255, 255, 0.07);
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        overflow-y: auto;
      }
      .stb-sidebar::-webkit-scrollbar { width: 5px; }
      .stb-sidebar::-webkit-scrollbar-track { background: transparent; }
      .stb-sidebar::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.14); border-radius: 999px; }

      /* 2x2 紧凑数据摘要卡 */
      .stb-summary-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        flex-shrink: 0;
      }
      .stb-stat-cell {
        background: #0f1117;
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-radius: 9px;
        padding: 6px 9px;
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
      }
      .stb-stat-label {
        font-size: 10.5px;
        color: #8f98ab;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-stat-value {
        font-size: 15px;
        font-weight: 700;
        color: #f4f7fc;
        line-height: 1.25;
        font-variant-numeric: tabular-nums;
        display: flex;
        align-items: baseline;
        gap: 3px;
        white-space: nowrap;
      }
      .stb-stat-unit {
        font-size: 10.5px;
        font-weight: 500;
        color: #8f98ab;
      }
      .stb-stat-sub {
        font-size: 10px;
        color: #778094;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-stat-s { color: #f6cf5b; }
      .stb-stat-a { color: #c89eff; }
      .stb-stat-sep { color: #596070; font-size: 12px; font-weight: 500; }
      .stb-stat-amber { color: #ffb95c; }
      .stb-stat-cyan { color: #67d3fa; }
      .stb-stat-muted { color: #626a7b; }

      /* 垂直两阶段进度追踪器 */
      .stb-pipeline-card {
        flex-shrink: 0;
        background: #0f1117;
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-radius: 10px;
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .stb-pipeline-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 11px;
        font-weight: 700;
        color: #bcc4d4;
        letter-spacing: 0.02em;
      }
      .stb-pipeline-pct {
        font-size: 11px;
        font-weight: 700;
        color: #f3cc58;
        font-variant-numeric: tabular-nums;
      }
      .stb-stage-list {
        display: flex;
        flex-direction: column;
        gap: 0;
      }
      .stb-stage-item {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        position: relative;
        padding-bottom: 6px;
      }
      .stb-stage-item:last-child {
        padding-bottom: 0;
      }
      .stb-stage-rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        flex-shrink: 0;
        align-self: stretch;
      }
      .stb-stage-dot {
        width: 19px;
        height: 19px;
        border-radius: 50%;
        background: #1a1e28;
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #8f98ab;
        font-size: 10px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .stb-stage-line {
        width: 1.5px;
        flex: 1 1 auto;
        min-height: 9px;
        margin-top: 3px;
        background: rgba(255, 255, 255, 0.10);
      }
      .stb-stage-item.is-done .stb-stage-line {
        background: rgba(82, 214, 154, 0.55);
      }
      .stb-stage-item.is-active .stb-stage-dot {
        background: rgba(242, 201, 76, 0.16);
        border-color: #f2c94c;
        color: #f5d36d;
      }
      .stb-stage-item.is-done .stb-stage-dot {
        background: rgba(82, 214, 154, 0.16);
        border-color: rgba(82, 214, 154, 0.65);
        color: #6fe3ad;
      }
      .stb-stage-item.is-stopped .stb-stage-dot {
        background: rgba(245, 174, 74, 0.16);
        border-color: rgba(245, 174, 74, 0.58);
        color: #ffc870;
      }
      .stb-stage-item.is-error .stb-stage-dot {
        background: rgba(235, 92, 108, 0.18);
        border-color: rgba(235, 92, 108, 0.65);
        color: #ff94a0;
      }
      .stb-stage-body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding-top: 1px;
      }
      .stb-stage-name {
        font-size: 11.5px;
        font-weight: 700;
        color: #e4eaf6;
        line-height: 1.3;
      }
      .stb-stage-item.is-pending .stb-stage-name {
        color: #9ba3b4;
        font-weight: 600;
      }
      .stb-stage-detail {
        font-size: 10.5px;
        color: #8891a5;
        line-height: 1.35;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .stb-stage-item.is-active .stb-stage-detail {
        color: #f5d87e;
      }
      .stb-stage-item.is-done .stb-stage-detail {
        color: #7ee3b4;
      }

      .stb-progress-wrap {
        height: 4px;
        background: rgba(255, 255, 255, 0.08);
        border-radius: 999px;
        overflow: hidden;
        display: none;
      }
      .stb-progress-wrap.show {
        display: block;
      }
      .stb-progress-bar {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #f2c94c 0%, #52d69a 100%);
        border-radius: 999px;
        transition: width 0.2s ease;
      }

      /* ─── 采集范围切换 ─── */
      .stb-scope-card {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
        padding: 8px 10px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        background: #141926;
      }
      .stb-scope-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .stb-scope-title {
        font-size: 11px;
        font-weight: 700;
        color: #c5cee0;
      }
      .stb-scope-group {
        display: inline-flex;
        padding: 2px;
        border-radius: 8px;
        background: #0d1119;
        border: 1px solid rgba(255, 255, 255, 0.08);
        gap: 2px;
      }
      .stb-scope-btn {
        border: none;
        border-radius: 6px;
        background: transparent;
        color: #909bb0;
        font-size: 10.5px;
        font-weight: 600;
        padding: 3px 8px;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .stb-scope-btn:hover:not(:disabled) { color: #e6ecf8; }
      .stb-scope-btn.active {
        background: rgba(242, 201, 76, 0.16);
        color: #f4d577;
      }
      .stb-scope-btn:disabled { opacity: 0.55; cursor: default; }
      .stb-scope-hint {
        font-size: 10px;
        color: #7f899e;
        line-height: 1.35;
      }

      /* ─── 无打断 1→2 接力主操作区 + 底部双列次级操作行 ─── */
      .stb-action-stack {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .stb-relay-btn {
        width: 100%;
        min-height: 42px;
        padding: 7px 11px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background-color: #1c202a;
        color: #edf1f8;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 9px;
        text-align: left;
        transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
      }
      .stb-relay-btn:hover:not(:disabled) {
        background-color: #242936;
        border-color: rgba(255, 255, 255, 0.22);
      }
      .stb-relay-btn:disabled {
        opacity: 0.44;
        cursor: not-allowed;
        background-color: #161922;
        border-color: rgba(255, 255, 255, 0.07);
        color: #8c94a6;
      }
      .stb-relay-num {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        background-color: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #d2d8e5;
        font-size: 12px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .stb-relay-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .stb-relay-main {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.22;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-relay-sub {
        font-size: 10.5px;
        font-weight: 500;
        line-height: 1.25;
        opacity: 0.82;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-relay-icon {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        opacity: 0.9;
      }

      /* 激活态主焦点（绝区零标志金黄高对比主按钮） */
      .stb-relay-btn.is-primary {
        background: linear-gradient(180deg, #f5d365 0%, #e7ba3c 100%);
        border-color: #fae18c;
        color: #13151a;
        box-shadow: 0 5px 16px rgba(231, 186, 60, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.4);
      }
      .stb-relay-btn.is-primary:hover:not(:disabled) {
        background: linear-gradient(180deg, #f9dc7a 0%, #efc449 100%);
        border-color: #fde9a4;
      }
      .stb-relay-btn.is-primary .stb-relay-num {
        background-color: rgba(19, 21, 26, 0.16);
        border-color: rgba(19, 21, 26, 0.28);
        color: #13151a;
      }
      .stb-relay-btn.is-primary .stb-relay-sub {
        color: #2b2410;
        opacity: 0.92;
      }

      /* 完成退位次级态（按钮 1 完成后让出视觉焦点给按钮 2） */
      .stb-relay-btn.is-done {
        background-color: #181d26;
        border-color: rgba(82, 214, 154, 0.30);
        color: #dde4f2;
      }
      .stb-relay-btn.is-done:hover:not(:disabled) {
        background-color: #202633;
        border-color: rgba(82, 214, 154, 0.50);
      }
      .stb-relay-btn.is-done .stb-relay-num {
        background-color: rgba(82, 214, 154, 0.16);
        border-color: rgba(82, 214, 154, 0.52);
        color: #6fe3ad;
      }
      .stb-relay-btn.is-done .stb-relay-sub {
        color: #8f9bb0;
      }

      /* 已复制确认态（按钮 2 复制后的清晰反馈） */
      .stb-relay-btn.is-copied {
        background-color: #133124;
        border-color: #2f7d5b;
        color: #baf5d8;
        box-shadow: 0 3px 12px rgba(47, 125, 91, 0.22);
      }
      .stb-relay-btn.is-copied:hover:not(:disabled) {
        background-color: #19402f;
        border-color: #3d9e74;
      }
      .stb-relay-btn.is-copied .stb-relay-num {
        background-color: rgba(111, 227, 168, 0.2);
        border-color: rgba(111, 227, 168, 0.55);
        color: #7be8b3;
      }
      .stb-relay-btn.is-copied .stb-relay-sub {
        color: #8cdbb4;
      }

      /* 采集中危险停止态 */
      .stb-relay-btn.is-danger {
        background-color: #541f27;
        border-color: #9e3a48;
        color: #ffd2d8;
      }
      .stb-relay-btn.is-danger:hover:not(:disabled) {
        background-color: #692731;
        border-color: #bf4859;
      }
      .stb-relay-btn.is-danger .stb-relay-num {
        background-color: rgba(255, 197, 204, 0.14);
        border-color: rgba(255, 197, 204, 0.36);
        color: #ffd2d8;
      }

      /* 双列次级辅助操作行 */
      .stb-aux-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }

      /* 辅助操作按钮 */
      .stb-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        background-color: #1c202b;
        color: #dde4f2;
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1.2;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 0.13s ease, border-color 0.13s ease, color 0.13s ease;
      }
      .stb-btn:hover:not(:disabled) {
        background-color: #252b39;
        border-color: rgba(255, 255, 255, 0.22);
      }
      .stb-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .stb-btn-ghost {
        background-color: transparent;
        border-color: rgba(255, 255, 255, 0.11);
        color: #adb6c8;
      }
      .stb-btn-ghost:hover:not(:disabled) {
        background-color: rgba(255, 255, 255, 0.07);
        color: #f4f7fc;
        border-color: rgba(255, 255, 255, 0.20);
      }
      .stb-btn-aux-half {
        width: 100%;
        height: 30px;
        padding: 0 7px;
        font-size: 11px;
        background-color: #171b24;
        border-color: rgba(255, 255, 255, 0.09);
        color: #b7c0d2;
        overflow: hidden;
      }
      .stb-btn-aux-half span {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-btn-aux-half:hover:not(:disabled) {
        background-color: #202634;
        border-color: rgba(255, 255, 255, 0.18);
        color: #f1f4fa;
      }

      /* 左栏底部紧凑语义状态提示区 */
      #stb-zzz-status {
        margin-top: auto;
        flex-shrink: 0;
        display: flex;
        align-items: flex-start;
        gap: 7px;
        padding: 8px 10px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-left: 3px solid #6b768f;
        background: #0f1218;
        color: #b7c0d2;
        font-size: 11px;
        line-height: 1.48;
      }
      #stb-zzz-status .stb-status-icon {
        flex-shrink: 0;
        margin-top: 1px;
        display: inline-flex;
        color: #8f9bb2;
      }
      #stb-zzz-status .stb-status-text {
        flex: 1;
        min-width: 0;
        word-break: break-word;
      }
      #stb-zzz-status.is-working {
        background: rgba(34, 62, 108, 0.24);
        border-color: rgba(107, 182, 255, 0.28);
        border-left-color: #6bb6ff;
        color: #dbe9ff;
      }
      #stb-zzz-status.is-working .stb-status-icon { color: #7dbbff; }
      #stb-zzz-status.is-success {
        background: rgba(24, 72, 50, 0.26);
        border-color: rgba(82, 214, 154, 0.30);
        border-left-color: #52d69a;
        color: #b3f0d0;
      }
      #stb-zzz-status.is-success .stb-status-icon { color: #68e0a7; }
      #stb-zzz-status.is-warn {
        background: rgba(92, 62, 20, 0.26);
        border-color: rgba(245, 184, 85, 0.34);
        border-left-color: #f4b855;
        color: #ffd794;
      }
      #stb-zzz-status.is-warn .stb-status-icon { color: #f4b855; }
      #stb-zzz-status.is-error {
        background: rgba(98, 30, 40, 0.28);
        border-color: rgba(242, 106, 122, 0.36);
        border-left-color: #f26a7a;
        color: #ffc5cc;
      }
      #stb-zzz-status.is-error .stb-status-icon { color: #ff8a97; }

      /* ─── 右栏：全高独立滚动预览区 ─── */
      .stb-main {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        background: #0f1116;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        overflow: hidden;
      }
      .stb-preview-head {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .stb-preview-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .stb-preview-icon {
        color: #939db2;
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
      }
      .stb-preview-title {
        font-size: 12.5px;
        font-weight: 700;
        color: #e4eaf6;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stb-readonly-tag {
        font-size: 10.5px;
        font-weight: 600;
        color: #96a0b4;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.10);
        border-radius: 999px;
        padding: 2px 9px;
        white-space: nowrap;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .stb-readonly-tag.is-probing {
        color: #f6d365;
        background: rgba(242, 201, 76, 0.14);
        border-color: rgba(242, 201, 76, 0.45);
      }
      .stb-readonly-tag.is-complete {
        color: #74e6b1;
        background: rgba(82, 214, 154, 0.14);
        border-color: rgba(82, 214, 154, 0.42);
      }

      .stb-preview-toolbar {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .stb-pill-group {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
      }
      .stb-pill {
        background: #171a22;
        color: #9ca5b8;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
        transition: background-color 0.13s ease, color 0.13s ease, border-color 0.13s ease;
      }
      .stb-pill:hover {
        color: #f1f4fa;
        border-color: rgba(255, 255, 255, 0.20);
        background: #1f2430;
      }
      .stb-pill.active {
        background: rgba(242, 201, 76, 0.16);
        color: #f7d66b;
        border-color: rgba(242, 201, 76, 0.56);
        font-weight: 700;
      }

      .stb-search-row {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .stb-search-box {
        position: relative;
        flex: 1;
        min-width: 160px;
        display: flex;
        align-items: center;
      }
      .stb-search-icon {
        position: absolute;
        left: 10px;
        color: #7c8599;
        pointer-events: none;
        display: inline-flex;
      }
      .stb-input {
        width: 100%;
        height: 31px;
        background: #0b0d12;
        color: #f1f4fa;
        border: 1px solid rgba(255, 255, 255, 0.10);
        border-radius: 8px;
        padding: 0 28px 0 30px;
        font-size: 12px;
        outline: none;
        transition: border-color 0.14s ease, background-color 0.14s ease;
      }
      .stb-input::placeholder { color: #6e778b; }
      .stb-input:focus {
        border-color: rgba(242, 201, 76, 0.65);
        background: #0e1017;
      }
      #stb-sort-btn {
        height: 31px;
      }
      .stb-search-clear {
        position: absolute;
        right: 6px;
        width: 20px;
        height: 20px;
        border: none;
        border-radius: 50%;
        background: transparent;
        color: #8c95a8;
        cursor: pointer;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 0;
      }
      .stb-search-clear.show { display: inline-flex; }
      .stb-search-clear:hover {
        background: rgba(255, 255, 255, 0.10);
        color: #f1f4fa;
      }

      /* ─── 代理人卡片列表（全高独立滚动） ─── */
      #stb-zzz-list {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-radius: 10px;
        padding: 7px;
        background: #0b0d12;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      #stb-zzz-list::-webkit-scrollbar { width: 6px; }
      #stb-zzz-list::-webkit-scrollbar-track { background: transparent; }
      #stb-zzz-list::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.14); border-radius: 999px; }
      #stb-zzz-list::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.24); }

      .stb-empty-state {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        color: #8d96aa;
        padding: 32px 20px;
        text-align: center;
      }
      .stb-empty-icon {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: #151821;
        border: 1px solid rgba(255, 255, 255, 0.09);
        color: #939db2;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .stb-empty-title {
        font-size: 13px;
        font-weight: 700;
        color: #d4dce9;
      }
      .stb-empty-sub {
        font-size: 11.5px;
        color: #858fa3;
        max-width: 340px;
        line-height: 1.55;
      }

      .stb-av-card {
        background: #161921;
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-left: 3px solid #596378;
        border-radius: 9px;
        padding: 8px 11px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        transition: background-color 0.13s ease, border-color 0.13s ease, box-shadow 0.13s ease;
      }
      .stb-av-card:hover {
        background: #1c202a;
        border-color: rgba(255, 255, 255, 0.15);
      }
      .stb-av-card.is-s { border-left-color: #f2c94c; }
      .stb-av-card.is-a { border-left-color: #b182ff; }
      .stb-extra-tools, .stb-extra-choice {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        color: #c8d1e2;
      }
      .stb-extra-tools { flex-wrap: wrap; }
      .stb-extra-tools[hidden] { display: none; }
      #stb-extra-count { margin-right: auto; }
      .stb-extra-choice { cursor: pointer; white-space: nowrap; }
      .stb-extra-choice input {
        appearance: auto;
        accent-color: #f3cc58;
        width: 15px;
        height: 15px;
        margin: 0;
        cursor: pointer;
      }
      .stb-extra-choice:has(input:checked) { color: #f5d36d; }
      .stb-av-card.is-probing {
        background: #1f232e;
        border-color: rgba(242, 201, 76, 0.72);
        box-shadow: 0 0 0 1px rgba(242, 201, 76, 0.24);
      }

      .stb-av-row1 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .stb-av-ident {
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        flex-wrap: wrap;
      }
      .stb-av-name {
        font-weight: 700;
        font-size: 13px;
        color: #f5f7fc;
        white-space: nowrap;
      }
      .stb-av-right {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }

      .stb-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 6px;
        border-radius: 5px;
        font-size: 10.5px;
        font-weight: 700;
        line-height: 1.45;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .stb-b-s { background: rgba(242, 201, 76, 0.16); color: #f9d870; border: 1px solid rgba(242, 201, 76, 0.44); }
      .stb-b-a { background: rgba(177, 130, 255, 0.15); color: #d8b8ff; border: 1px solid rgba(177, 130, 255, 0.42); }
      .stb-b-meta {
        background: rgba(255, 255, 255, 0.05);
        color: #c2cadb;
        border: 1px solid rgba(255, 255, 255, 0.10);
        font-weight: 600;
      }
      .stb-b-builtin {
        background: rgba(255, 255, 255, 0.03);
        color: #8c96aa;
        border: 1px solid rgba(255, 255, 255, 0.08);
        font-weight: 500;
      }
      .stb-b-rec {
        background: rgba(103, 211, 250, 0.11);
        color: #7cd8fb;
        border: 1px solid rgba(103, 211, 250, 0.30);
        font-weight: 600;
      }
      .stb-el-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .stb-b-rank {
        background: rgba(255, 255, 255, 0.05);
        color: #b4bdcf;
        border: 1px solid rgba(255, 255, 255, 0.09);
        font-weight: 600;
      }
      .stb-b-rank-max {
        background: rgba(177, 130, 255, 0.16);
        color: #dec7ff;
        border: 1px solid rgba(177, 130, 255, 0.42);
      }
      .stb-b-lv-max { background: rgba(82, 214, 154, 0.13); color: #7ae5b3; border: 1px solid rgba(82, 214, 154, 0.34); }
      .stb-b-lv-cap { background: rgba(245, 174, 74, 0.15); color: #ffc670; border: 1px solid rgba(245, 174, 74, 0.38); }
      .stb-b-lv-mid { background: rgba(107, 182, 255, 0.14); color: #94cbff; border: 1px solid rgba(107, 182, 255, 0.34); }
      .stb-b-locked { background: rgba(255, 255, 255, 0.05); color: #96a0b4; border: 1px solid rgba(255, 255, 255, 0.10); font-weight: 600; }
      .stb-b-core-max { background: rgba(82, 214, 154, 0.13); color: #7ae5b3; border: 1px solid rgba(82, 214, 154, 0.34); }
      .stb-b-core-mid { background: rgba(245, 174, 74, 0.14); color: #f6c077; border: 1px solid rgba(245, 174, 74, 0.34); }
      .stb-b-probing {
        background: rgba(242, 201, 76, 0.2);
        color: #ffde7a;
        border: 1px solid rgba(242, 201, 76, 0.72);
      }
      .stb-b-probed {
        background: rgba(82, 214, 154, 0.16);
        color: #7ee8b6;
        border: 1px solid rgba(82, 214, 154, 0.48);
      }

      .stb-av-row2 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px 10px;
        padding-top: 1px;
      }
      .stb-skill-chips {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .stb-skill-chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 36px;
        gap: 3px;
        padding: 1px 5px;
        border-radius: 5px;
        background: #101218;
        border: 1px solid rgba(255, 255, 255, 0.08);
        font-size: 10.5px;
        line-height: 1.45;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .stb-skill-k { color: #858fa4; font-weight: 500; }
      .stb-skill-v { color: #e2e8f5; font-weight: 700; }
      .stb-skill-chip.is-high {
        border-color: rgba(82, 214, 154, 0.30);
        background: rgba(82, 214, 154, 0.08);
      }
      .stb-skill-chip.is-high .stb-skill-v { color: #85e6b9; }

      .stb-wp-line {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        min-width: 0;
        font-size: 11px;
        line-height: 1.4;
      }
      .stb-wp-tag {
        display: inline-flex;
        align-items: center;
        padding: 1px 6px;
        border-radius: 5px;
        font-size: 10.5px;
        font-weight: 700;
        white-space: nowrap;
      }
      .stb-wp-tag-eq-max { background: rgba(82, 214, 154, 0.13); color: #7be8b3; border: 1px solid rgba(82, 214, 154, 0.34); }
      .stb-wp-tag-eq-low { background: rgba(245, 174, 74, 0.15); color: #ffc870; border: 1px solid rgba(245, 174, 74, 0.36); }
      .stb-wp-tag-bag { background: rgba(103, 211, 250, 0.13); color: #72dbff; border: 1px solid rgba(103, 211, 250, 0.34); }
      .stb-wp-tag-miss { background: rgba(255, 255, 255, 0.05); color: #9ca5b8; border: 1px solid rgba(255, 255, 255, 0.10); }
      .stb-wp-detail {
        color: #c8d1e2;
        font-variant-numeric: tabular-nums;
      }
      .stb-wp-extra {
        color: #8b94a8;
      }

      /* ─── 窄屏自动回退为上下结构 ─── */
      @media (max-width: 720px) {
        #stb-zzz-panel {
          right: 12px;
          bottom: 68px;
          width: calc(100vw - 24px);
          height: min(86vh, 760px);
        }
        .stb-workspace {
          flex-direction: column;
          overflow-y: auto;
        }
        .stb-sidebar {
          width: 100%;
          border-right: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          overflow-y: visible;
        }
        .stb-main {
          flex: 1 0 320px;
          min-height: 320px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .stb-spin, #stb-zzz-fab.is-running .stb-fab-dot { animation: none; }
        #stb-zzz-fab, .stb-btn, .stb-relay-btn, .stb-pill, .stb-av-card, .stb-progress-bar { transition: none; }
      }
    `;
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.id = 'stb-zzz-fab';
    fab.type = 'button';
    fab.innerHTML = `<span class="stb-fab-dot" aria-hidden="true"></span>${ICONS.team}<span id="stb-fab-label">自动配队采集</span>`;
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'stb-zzz-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'OneDragon 自动配队采集器');
    panel.innerHTML = `
      <div class="stb-header">
        <span class="stb-brand-icon">${ICONS.team}</span>
        <div class="stb-title-wrap">
          <span class="stb-title">OneDragon 自动配队采集器</span>
          <span class="stb-ver-pill" title="采集脚本版本">v${escapeHtml(SCRIPT_VERSION)}</span>
          <span class="stb-role-pill" id="stb-role-pill">未读取账号</span>
        </div>
        <button class="stb-btn stb-btn-ghost" type="button" id="stb-close-btn" title="收起面板 (Esc)">${ICONS.close}<span>收起</span></button>
      </div>

      <div class="stb-workspace">
        <aside class="stb-sidebar" aria-label="采集控制区">
          <div class="stb-summary-grid" id="stb-summary-grid">
            <div class="stb-stat-cell">
              <span class="stb-stat-label">已拥有代理人</span>
              <span class="stb-stat-value" id="stb-stat-owned"><span class="stb-stat-muted">--</span></span>
              <span class="stb-stat-sub" id="stb-stat-total-sub">等待采集</span>
            </div>
            <div class="stb-stat-cell">
              <span class="stb-stat-label">S / A 级分布</span>
              <span class="stb-stat-value" id="stb-stat-rarity"><span class="stb-stat-muted">--</span></span>
              <span class="stb-stat-sub">已拥有统计</span>
            </div>
            <div class="stb-stat-cell">
              <span class="stb-stat-label">专属音擎</span>
              <span class="stb-stat-value" id="stb-stat-sig"><span class="stb-stat-muted">--</span></span>
              <span class="stb-stat-sub" id="stb-stat-sig-sub">含仓库未装备</span>
            </div>
            <div class="stb-stat-cell">
              <span class="stb-stat-label">未满级代理人</span>
              <span class="stb-stat-value" id="stb-stat-unmax"><span class="stb-stat-muted">--</span></span>
              <span class="stb-stat-sub">含核心与专武</span>
            </div>
          </div>

          <div class="stb-pipeline-card" id="stb-pipeline-card">
            <div class="stb-pipeline-head">
              <span>采集进度</span>
              <span class="stb-pipeline-pct" id="stb-pipeline-pct">待开始</span>
            </div>
            <div class="stb-stage-list">
              <div class="stb-stage-item is-pending" id="stb-stage-1">
                <div class="stb-stage-rail">
                  <span class="stb-stage-dot" id="stb-stage1-dot">1</span>
                  <span class="stb-stage-line"></span>
                </div>
                <div class="stb-stage-body">
                  <div class="stb-stage-name">读取代理人名单与练度</div>
                  <div class="stb-stage-detail" id="stb-stage1-detail">等待开始采集</div>
                </div>
              </div>
              <div class="stb-stage-item is-pending" id="stb-stage-2">
                <div class="stb-stage-rail">
                  <span class="stb-stage-dot" id="stb-stage2-dot">2</span>
                </div>
                <div class="stb-stage-body">
                  <div class="stb-stage-name">采集核心映射与库存</div>
                  <div class="stb-stage-detail" id="stb-stage2-detail">读取完成后自动执行，亦可先加选未拥有</div>
                </div>
              </div>
            </div>
            <div class="stb-progress-wrap" id="stb-progress-wrap">
              <div class="stb-progress-bar" id="stb-progress-bar"></div>
            </div>
          </div>

          <div class="stb-scope-card" id="stb-scope-card">
            <div class="stb-scope-head">
              <span class="stb-scope-title">采集范围</span>
              <div class="stb-scope-group" id="stb-scope-group" role="group" aria-label="采集范围">
                <button class="stb-scope-btn" type="button" data-scope="all_owned" title="采集全部已拥有代理人，缺失材料家族自动补探">全部已拥有</button>
                <button class="stb-scope-btn" type="button" data-scope="unmaxed" title="只采未达标代理人，已达标（Lv60 + 核心F + 专武Lv60）跳过">跳过已达标</button>
              </div>
            </div>
            <div class="stb-scope-hint" id="stb-scope-hint">已达标 = Lv60 + 核心技 F + 持有专武则专武 Lv60；缺失材料家族自动补探</div>
          </div>

          <div class="stb-action-stack">
            <button class="stb-relay-btn is-primary" type="button" id="stb-collect-btn">
              <span class="stb-relay-num" id="stb-collect-num">1</span>
              <span class="stb-relay-text">
                <span class="stb-relay-main" id="stb-collect-label">采集快照数据</span>
                <span class="stb-relay-sub" id="stb-collect-sub">自动读取练度并采集材料</span>
              </span>
              <span class="stb-relay-icon" id="stb-collect-icon">${ICONS.collect}</span>
            </button>

            <button class="stb-relay-btn is-danger" type="button" id="stb-stop-btn" style="display:none;">
              <span class="stb-relay-num">${ICONS.stop}</span>
              <span class="stb-relay-text">
                <span class="stb-relay-main">停止采集</span>
                <span class="stb-relay-sub" id="stb-stop-sub">等待当前请求结束后汇总已采集数据</span>
              </span>
            </button>

            <button class="stb-relay-btn" type="button" id="stb-copy-btn" disabled>
              <span class="stb-relay-num" id="stb-copy-num">2</span>
              <span class="stb-relay-text">
                <span class="stb-relay-main" id="stb-copy-label">复制快照 JSON</span>
                <span class="stb-relay-sub" id="stb-copy-sub">完成步骤 1 采集后启用</span>
              </span>
              <span class="stb-relay-icon" id="stb-copy-icon">${ICONS.copy}</span>
            </button>

            <div class="stb-aux-row">
              <button class="stb-btn stb-btn-aux-half" type="button" id="stb-roster-btn" title="先读取名单并在「未拥有」中手动加选角色">
                ${ICONS.database}<span id="stb-roster-label">先读名单 / 加选</span>
              </button>
              <button class="stb-btn stb-btn-aux-half" type="button" id="stb-download-btn" disabled title="导出本地 JSON 文件">
                ${ICONS.download}<span id="stb-download-label">下载 JSON</span>
              </button>
            </div>
          </div>

          <div id="stb-zzz-status" class="is-idle" role="status" aria-live="polite">
            <span class="stb-status-icon" id="stb-status-icon">${ICONS.info}</span>
            <span class="stb-status-text" id="stb-status-text">就绪：直接复用当前官方页面登录态，仅本地剪贴板传递数据，无端口监听，不导出 Cookie。</span>
          </div>
        </aside>

        <main class="stb-main" aria-label="代理人练度预览区">
          <div class="stb-preview-head">
            <div class="stb-preview-title-row">
              <span class="stb-preview-icon">${ICONS.database}</span>
              <span class="stb-preview-title" id="stb-preview-title">代理人练度一览 · 等待采集账号数据</span>
            </div>
            <span class="stb-readonly-tag" id="stb-probe-counter">待采集</span>
          </div>

          <div class="stb-preview-toolbar">
            <div class="stb-pill-group" id="stb-filter-pills">
              <button class="stb-pill active" type="button" data-filter="unlocked">已拥有</button>
              <button class="stb-pill" type="button" data-filter="S">S 级</button>
              <button class="stb-pill" type="button" data-filter="A">A 级</button>
              <button class="stb-pill" type="button" data-filter="unmaxed">未满级</button>
              <button class="stb-pill" type="button" data-filter="locked">未拥有</button>
            </div>
            <div class="stb-search-row">
              <div class="stb-search-box">
                <span class="stb-search-icon">${ICONS.search}</span>
                <input class="stb-input" id="stb-search" type="text" placeholder="搜索代理人、属性、特性或音擎名称" aria-label="搜索代理人、属性、特性或音擎名称" />
                <button class="stb-search-clear" type="button" id="stb-search-clear" aria-label="清空搜索">${ICONS.clear}</button>
              </div>
              <button class="stb-btn" type="button" id="stb-sort-btn">${ICONS.sortDesc}<span>等级降序</span></button>
            </div>
            <div class="stb-extra-tools" id="stb-extra-tools" hidden>
              <span id="stb-extra-count" aria-live="polite"></span>
              <button class="stb-pill" type="button" id="stb-extra-all">全选当前列表</button>
              <button class="stb-pill" type="button" id="stb-extra-clear">清空加选</button>
            </div>
          </div>

          <div id="stb-zzz-list">
            <div class="stb-empty-state">
              <span class="stb-empty-icon">${ICONS.database}</span>
              <div class="stb-empty-title">尚未采集代理人数据</div>
              <div class="stb-empty-sub">点击左侧步骤 1「采集快照数据」直接采集，或点击「先读名单 / 加选」勾选未拥有及预告代理人后再采集。</div>
            </div>
          </div>
        </main>
      </div>
    `;
    document.body.appendChild(panel);

    const fabLabelEl = fab.querySelector('#stb-fab-label');
    const statusBar = panel.querySelector('#stb-zzz-status');
    const statusIconEl = panel.querySelector('#stb-status-icon');
    const statusTextEl = panel.querySelector('#stb-status-text');
    const listEl = panel.querySelector('#stb-zzz-list');
    const searchEl = panel.querySelector('#stb-search');
    const searchClearBtn = panel.querySelector('#stb-search-clear');
    const rolePill = panel.querySelector('#stb-role-pill');
    const previewTitleEl = panel.querySelector('#stb-preview-title');
    const probeCounterEl = panel.querySelector('#stb-probe-counter');

    const statOwnedEl = panel.querySelector('#stb-stat-owned');
    const statTotalSubEl = panel.querySelector('#stb-stat-total-sub');
    const statRarityEl = panel.querySelector('#stb-stat-rarity');
    const statSigEl = panel.querySelector('#stb-stat-sig');
    const statSigSubEl = panel.querySelector('#stb-stat-sig-sub');
    const statUnmaxEl = panel.querySelector('#stb-stat-unmax');

    const pipelinePctEl = panel.querySelector('#stb-pipeline-pct');
    const stage1Item = panel.querySelector('#stb-stage-1');
    const stage1Dot = panel.querySelector('#stb-stage1-dot');
    const stage1DetailEl = panel.querySelector('#stb-stage1-detail');
    const stage2Item = panel.querySelector('#stb-stage-2');
    const stage2Dot = panel.querySelector('#stb-stage2-dot');
    const stage2DetailEl = panel.querySelector('#stb-stage2-detail');
    const progressWrap = panel.querySelector('#stb-progress-wrap');
    const progressBar = panel.querySelector('#stb-progress-bar');

    const collectBtn = panel.querySelector('#stb-collect-btn');
    const collectNumEl = panel.querySelector('#stb-collect-num');
    const collectLabelEl = panel.querySelector('#stb-collect-label');
    const collectSubEl = panel.querySelector('#stb-collect-sub');
    const collectIconEl = panel.querySelector('#stb-collect-icon');
    const stopBtn = panel.querySelector('#stb-stop-btn');
    const stopSubEl = panel.querySelector('#stb-stop-sub');
    const rosterBtn = panel.querySelector('#stb-roster-btn');
    const rosterLabelEl = panel.querySelector('#stb-roster-label');
    const copyBtn = panel.querySelector('#stb-copy-btn');
    const copyNumEl = panel.querySelector('#stb-copy-num');
    const copyLabelEl = panel.querySelector('#stb-copy-label');
    const copySubEl = panel.querySelector('#stb-copy-sub');
    const copyIconEl = panel.querySelector('#stb-copy-icon');
    const downloadBtn = panel.querySelector('#stb-download-btn');
    const downloadLabelEl = panel.querySelector('#stb-download-label');
    const sortBtn = panel.querySelector('#stb-sort-btn');
    const filterPillsEl = panel.querySelector('#stb-filter-pills');
    const extraTools = panel.querySelector('#stb-extra-tools');
    const extraCount = panel.querySelector('#stb-extra-count');
    const extraAll = panel.querySelector('#stb-extra-all');
    const extraClear = panel.querySelector('#stb-extra-clear');
    const scopeGroupEl = panel.querySelector('#stb-scope-group');
    const scopeHintEl = panel.querySelector('#stb-scope-hint');
    loadCollectScope();

    function setStatus(msg, level = 'idle') {
      statusBar.className = `is-${level}`;
      if (level === 'success') statusIconEl.innerHTML = ICONS.check;
      else if (level === 'error') statusIconEl.innerHTML = ICONS.error;
      else if (level === 'working') statusIconEl.innerHTML = ICONS.spinner;
      else statusIconEl.innerHTML = ICONS.info;
      statusTextEl.textContent = msg;
    }

    function getUnlockedAvatars() {
      return state.avatars.filter((a) => a.unlocked);
    }

    function scopeLabel(scope = state.collectScope) {
      return scope === 'unmaxed' ? '跳过已达标' : '全部已拥有';
    }

    function loadCollectScope() {
      try {
        const saved = localStorage.getItem(COLLECT_SCOPE_KEY);
        if (saved === 'all_owned' || saved === 'unmaxed') state.collectScope = saved;
      } catch { /* 忽略本地存储不可用 */ }
    }

    function saveCollectScope() {
      try {
        localStorage.setItem(COLLECT_SCOPE_KEY, state.collectScope);
      } catch { /* 忽略本地存储不可用 */ }
    }

    function isAvatarFulfilled(av) {
      return Boolean(av && av.unlocked && !isAgentUnmaxed(av, state.weaponMap));
    }

    function getOwnedForScope() {
      const owned = getUnlockedAvatars();
      return state.collectScope === 'unmaxed'
        ? owned.filter((av) => !isAvatarFulfilled(av))
        : owned;
    }

    function syncScopeControl() {
      if (!scopeGroupEl) return;
      scopeGroupEl.querySelectorAll('.stb-scope-btn').forEach((btn) => {
        const active = btn.dataset.scope === state.collectScope;
        btn.classList.toggle('active', active);
        btn.disabled = state.running;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (scopeHintEl) {
        scopeHintEl.textContent = state.collectScope === 'unmaxed'
          ? '跳过已达标（Lv60 + 核心技 F + 持有专武则专武 Lv60），缺失材料家族自动补探'
          : '采集全部已拥有代理人；缺失材料家族自动补探，确保库存完整';
      }
    }

    function roleQuery(role) {
      return `uid=${encodeURIComponent(role.uid)}&region=${encodeURIComponent(role.region)}`;
    }

    function saveExtraIds() {
      try {
        if (state.extraIds.size) {
          localStorage.setItem(state.extraKey, JSON.stringify([...state.extraIds]));
        } else {
          localStorage.removeItem(state.extraKey);
        }
        return true;
      } catch {
        return false;
      }
    }

    function restoreExtraIds(role, locked) {
      const key = `stb:zzz:extra-avatars:v1:${roleQuery(role)}`;
      if (state.extraKey !== key) {
        state.extraKey = key;
        state.extraIds.clear();
        try {
          const saved = JSON.parse(localStorage.getItem(key) || '[]');
          if (Array.isArray(saved)) state.extraIds = new Set(saved.filter(Number.isSafeInteger));
        } catch {
          return;
        }
      }
      const available = new Set(locked.map(avatar => avatar.avatar_id));
      const previousSize = state.extraIds.size;
      for (const id of state.extraIds) {
        if (!available.has(id)) state.extraIds.delete(id);
      }
      if (previousSize !== state.extraIds.size) saveExtraIds();
    }

    async function readBasicEntries(query, cachedList) {
      const data = cachedList || await apiRequest(
        `https://${API_HOST_LIST}/event/nap_cultivate_tool/user/avatar_basic_list?${query}`
      );
      const entries = (data?.list || []).filter(entry => Number(entry?.avatar?.id) > 0);
      if (!entries.length) throw new Error('官方养成指南未返回代理人列表，请刷新页面后重试。');
      return entries;
    }

    function resetSnapshot({ clearCache = false } = {}) {
      state.lastJson = '';
      state.lastMeta = null;
      state.copiedOnce = false;
      state.probingAvatarId = 0;
      if (clearCache) {
        state.materialCache = createMaterialCache();
        state.probedIds.clear();
      } else {
        syncProbedIdsFromCache();
      }
      PAGE_WIN.__stbLastSnapshotJson = '';
    }

    function resolveProbeWeaponId(av) {
      return av.signature_weapon_id
        || (av.equipped_weapon && av.equipped_weapon.weapon_id)
        || (state.weapons.find((w) => w.profession === av.profession) || {}).weapon_id
        || 0;
    }

    function isCatalogProbeMode() {
      if (!CATALOG_PROBE_IDS.length || !state.avatars.length) return false;
      const byId = new Map(state.avatars.map((a) => [a.avatar_id, a]));
      return CATALOG_PROBE_IDS.every((id) => {
        const av = byId.get(id);
        return Boolean(av && !av.is_teaser);
      });
    }

    function catalogFamiliesOfId(aid) {
      if (typeof CATALOG_FAMILIES === 'undefined') return [];
      const raw = CATALOG_FAMILIES[String(aid)];
      if (!raw) return [];
      const fams = [];
      if (raw[0]) fams.push(`e${raw[0]}`);
      if (raw[1]) fams.push(`p${raw[1]}`);
      if (raw[2]) fams.push(`x${raw[2]}`);
      if (raw[3]) fams.push(`w${raw[3]}`);
      return fams;
    }

    function computeTargetPlan() {
      const byId = new Map(state.avatars.map((avatar) => [avatar.avatar_id, avatar]));
      const owned = getUnlockedAvatars();
      const baseOwned = getOwnedForScope();
      const chosenIds = new Set();
      const targets = [];
      const addIfPresent = (avatar) => {
        if (!avatar || chosenIds.has(avatar.avatar_id)) return false;
        chosenIds.add(avatar.avatar_id);
        targets.push(avatar);
        return true;
      };
      for (const av of baseOwned) addIfPresent(av);
      const baseCount = targets.length;
      const extraAvatars = state.avatars.filter((avatar) => !avatar.unlocked && state.extraIds.has(avatar.avatar_id));
      for (const av of extraAvatars) addIfPresent(av);
      if (!isCatalogProbeMode()) {
        return {
          targets,
          baseCount,
          skippedCount: owned.filter((av) => !chosenIds.has(av.avatar_id)).length,
          coverageCount: 0,
          extraCount: extraAvatars.length,
          unknownCount: 0,
        };
      }
      // 1) 自动补采尚未收录进插件内置静态库的新版本/预告代理人
      const unknownAvatars = state.avatars.filter((av) => !CATALOG_KNOWN_IDS.has(av.avatar_id));
      for (const av of unknownAvatars) addIfPresent(av);
      // 2) 材料家族覆盖：用内置探针补齐基础范围未覆盖的材料家族，避免库存缺项
      let coverageCount = 0;
      const covered = new Set();
      for (const av of targets) {
        for (const fam of catalogFamiliesOfId(av.avatar_id)) covered.add(fam);
      }
      const universe = new Set();
      for (const aid of Object.keys(CATALOG_FAMILIES || {})) {
        for (const fam of catalogFamiliesOfId(aid)) universe.add(fam);
      }
      while (true) {
        if (![...universe].some((fam) => !covered.has(fam))) break;
        let bestId = 0;
        let bestGain = 0;
        for (const pid of CATALOG_PROBE_IDS) {
          if (chosenIds.has(pid) || !byId.has(pid)) continue;
          const gain = catalogFamiliesOfId(pid).filter((fam) => universe.has(fam) && !covered.has(fam)).length;
          if (gain > bestGain) {
            bestGain = gain;
            bestId = pid;
          }
        }
        if (!bestId) break;
        if (addIfPresent(byId.get(bestId))) coverageCount += 1;
        for (const fam of catalogFamiliesOfId(bestId)) covered.add(fam);
      }
      // 3) 校验每个已实装特性至少有一位探针具备可用音擎，否则从名单中选取同特性备用角色补齐
      const coveredWeaponProfs = new Set(
        targets
          .filter((av) => av.profession > 0 && !av.is_teaser && resolveProbeWeaponId(av) > 0)
          .map((av) => av.profession)
      );
      const presentProfs = new Set(
        state.avatars
          .filter((av) => av.profession > 0 && !av.is_teaser)
          .map((av) => av.profession)
      );
      for (const prof of presentProfs) {
        if (coveredWeaponProfs.has(prof)) continue;
        const backup = state.avatars.find(
          (av) =>
            av.profession === prof
            && !av.is_teaser
            && !chosenIds.has(av.avatar_id)
            && resolveProbeWeaponId(av) > 0
        );
        if (backup) {
          if (addIfPresent(backup)) coverageCount += 1;
          coveredWeaponProfs.add(prof);
        }
      }
      return {
        targets,
        baseCount,
        skippedCount: owned.filter((av) => !chosenIds.has(av.avatar_id)).length,
        coverageCount,
        extraCount: extraAvatars.length,
        unknownCount: unknownAvatars.length,
      };
    }

    function getTargetAvatars() {
      return computeTargetPlan().targets;
    }

    function getPendingTargets() {
      const targets = getTargetAvatars();
      if (!state.rosterQuery || state.materialCache.query !== state.rosterQuery) return targets;
      return targets.filter((avatar) => !state.materialCache.completeIds.has(avatar.avatar_id));
    }

    function hasCachedInventory() {
      return Boolean(
        state.rosterQuery
        && state.materialCache.query === state.rosterQuery
        && Object.keys(state.materialCache.inventory).length > 0
      );
    }

    function syncProbedIdsFromCache() {
      state.probedIds.clear();
      if (!state.rosterQuery || state.materialCache.query !== state.rosterQuery) return;
      for (const avatar of getTargetAvatars()) {
        if (state.materialCache.completeIds.has(avatar.avatar_id)) {
          state.probedIds.add(avatar.avatar_id);
        }
      }
    }

    function prepareSelection() {
      const owned = getUnlockedAvatars().length;
      const plan = computeTargetPlan();
      const targets = plan.targets;
      state.probeCount = targets.length;
      syncProbedIdsFromCache();
      const pendingCount = getPendingTargets().length;
      const reusedCount = Math.max(0, state.probeCount - pendingCount);
      state.stage2State = 'pending';
      if (isCatalogProbeMode()) {
        const parts = [];
        if (state.collectScope === 'unmaxed') {
          parts.push(`未达标 ${plan.baseCount} 位`);
          if (plan.skippedCount > 0) parts.push(`跳过已达标 ${plan.skippedCount} 位`);
        } else {
          parts.push(`全部已拥有 ${plan.baseCount} 位`);
        }
        if (plan.coverageCount > 0) parts.push(`补探 ${plan.coverageCount} 位`);
        if (plan.unknownCount > 0) parts.push(`新角色 ${plan.unknownCount} 位`);
        if (plan.extraCount > 0) parts.push(`加选 ${plan.extraCount} 位`);
        const baseText = parts.join(' · ');
        if (reusedCount > 0 && pendingCount > 0) {
          state.stage2Detail = `${baseText}（补采 ${pendingCount} 位）`;
        } else if (reusedCount > 0 && pendingCount === 0 && hasCachedInventory()) {
          state.stage2Detail = `${baseText}（已缓存，可直接更新）`;
        } else {
          state.stage2Detail = `${baseText}（共 ${plan.targets.length} 位）`;
        }
      } else if (state.collectScope === 'unmaxed') {
        const skipHint = plan.skippedCount > 0 ? ` · 跳过已达标 ${plan.skippedCount} 位` : '';
        if (reusedCount > 0 && pendingCount > 0) {
          state.stage2Detail = `未达标 ${plan.baseCount} 位 + 加选 ${state.extraIds.size}（补采 ${pendingCount} 位）${skipHint}`;
        } else if (reusedCount > 0 && pendingCount === 0 && hasCachedInventory()) {
          state.stage2Detail = `未达标 ${plan.baseCount} 位 + 加选 ${state.extraIds.size}（已缓存，可直接更新）${skipHint}`;
        } else {
          state.stage2Detail = `未达标 ${plan.baseCount} 位 + 加选 ${state.extraIds.size} 位${skipHint}`;
        }
      } else if (reusedCount > 0 && pendingCount > 0) {
        state.stage2Detail = `已拥有 ${owned} + 加选 ${state.extraIds.size}（补采 ${pendingCount} 位）`;
      } else if (reusedCount > 0 && pendingCount === 0 && hasCachedInventory()) {
        state.stage2Detail = `已拥有 ${owned} + 加选 ${state.extraIds.size}（已缓存，可直接更新）`;
      } else {
        state.stage2Detail = `已拥有 ${owned} 位 + 加选 ${state.extraIds.size} 位`;
      }
      state.progressPct = 15;
    }

    function syncExtraTools() {
      extraTools.hidden = state.filterMode !== 'locked' || !state.rosterQuery;
      extraCount.textContent = `已加选 ${state.extraIds.size} 位`;
      extraAll.disabled = state.running || !getVisibleAvatars().length;
      extraClear.disabled = state.running || !state.extraIds.size;
      listEl.querySelectorAll('input[data-extra-id]').forEach(input => {
        input.disabled = state.running;
        input.checked = state.extraIds.has(Number(input.dataset.extraId));
      });
    }

    function selectionChanged() {
      const saved = saveExtraIds();
      const hadSnapshot = Boolean(state.lastJson);
      resetSnapshot({ clearCache: false });
      prepareSelection();
      if (hadSnapshot) {
        renderAvatarList();
      } else {
        for (const avatar of state.avatars) {
          if (!avatar.unlocked) updateCardProbeStateInPlace(avatar.avatar_id);
        }
      }
      syncRelayButtons();
      const pendingCount = getPendingTargets().length;
      const message = saved ? '已记住本账号的选择' : '浏览器未能保存选择，本次仍可采集';
      let next = '请至少选择一位代理人。';
      if (state.probeCount) {
        if (pendingCount === 0 && hasCachedInventory()) {
          next = '已采缓存可复用，点击「更新快照数据」即可导出。';
        } else if (pendingCount < state.probeCount) {
          next = `点击「补采新增材料」仅需请求新增的 ${pendingCount} 位。`;
        } else {
          next = '确认后点击「开始采集材料」。';
        }
      }
      setStatus(`${message}。${next}`, saved ? 'idle' : 'warn');
    }

    function setCollectScope(scope) {
      if (state.running || (scope !== 'all_owned' && scope !== 'unmaxed') || scope === state.collectScope) return;
      state.collectScope = scope;
      saveCollectScope();
      const hadSnapshot = Boolean(state.lastJson);
      resetSnapshot({ clearCache: false });
      prepareSelection();
      if (hadSnapshot || state.avatars.length) renderAvatarList();
      syncScopeControl();
      syncRelayButtons();
      if (state.rosterQuery) {
        const pendingCount = getPendingTargets().length;
        const detail = scope === 'unmaxed'
          ? '只采集未达标代理人，已达标跳过；缺失材料家族自动补探。'
          : '采集全部已拥有代理人；缺失材料家族自动补探。';
        const next = state.probeCount
          ? (pendingCount === 0 && hasCachedInventory()
              ? '可点击「更新快照数据」复用缓存。'
              : `点击「开始采集材料」将采集 ${state.probeCount} 位。`)
          : '当前范围内暂无可采代理人。';
        setStatus(`采集范围已切换为「${scopeLabel()}」。${detail}${next}`, 'idle');
      }
    }

    function syncPipelineUI() {
      const applyStage = (el, dotEl, numStr, st) => {
        el.className = `stb-stage-item is-${st}`;
        if (st === 'active') dotEl.innerHTML = ICONS.spinnerXs;
        else if (st === 'done') dotEl.innerHTML = ICONS.stepCheck;
        else dotEl.textContent = numStr;
      };
      applyStage(stage1Item, stage1Dot, '1', state.stage1State);
      applyStage(stage2Item, stage2Dot, '2', state.stage2State);
      stage1DetailEl.textContent = state.stage1Detail;
      stage2DetailEl.textContent = state.stage2Detail;

      if (state.running) {
        progressWrap.classList.add('show');
        progressBar.style.width = `${Math.max(0, Math.min(100, state.progressPct))}%`;
        pipelinePctEl.textContent = state.progressText || `${state.progressPct}%`;
        fab.classList.add('is-running');
        fab.classList.remove('is-ready');
        if (fabLabelEl) fabLabelEl.textContent = `采集中 ${state.progressText || `${state.progressPct}%`}`;
      } else if (state.lastJson) {
        progressWrap.classList.add('show');
        progressBar.style.width = `${Math.max(0, Math.min(100, state.progressPct))}%`;
        pipelinePctEl.textContent = state.lastMeta && state.lastMeta.partial ? `${state.progressPct}% · 部分完成` : '100% · 已完成';
        fab.classList.remove('is-running');
        fab.classList.add('is-ready');
        if (fabLabelEl) fabLabelEl.textContent = state.copiedOnce ? '快照已复制' : '快照已就绪';
      } else {
        progressWrap.classList.remove('show');
        progressBar.style.width = '0%';
        fab.classList.remove('is-running', 'is-ready');
        if (fabLabelEl) fabLabelEl.textContent = '自动配队采集';
        if (state.stage1State === 'error' || state.stage2State === 'error') pipelinePctEl.textContent = '异常中断';
        else if (state.stage1State === 'stopped' || state.stage2State === 'stopped') pipelinePctEl.textContent = '已停止';
        else pipelinePctEl.textContent = state.rosterQuery ? '待确认范围' : '待开始';
      }
    }

    function syncProbeHeaderBadge() {
      const total = state.probeCount;
      probeCounterEl.classList.remove('is-probing', 'is-complete');
      if (state.running && state.stage2State === 'active' && total > 0) {
        probeCounterEl.classList.add('is-probing');
        probeCounterEl.textContent = `采集中 ${state.probedIds.size} / ${total}`;
      } else if (!state.running && state.lastJson && total > 0) {
        probeCounterEl.classList.add('is-complete');
        probeCounterEl.textContent = `已采 ${state.probedIds.size} / ${total}`;
      } else {
        probeCounterEl.textContent = state.rosterQuery ? `待采集 ${total} 位` : '待采集';
      }
    }

    function syncRelayButtons() {
      const hasSnapshot = Boolean(state.lastJson);
      syncExtraTools();
      syncScopeControl();

      if (state.running) {
        collectBtn.style.display = 'none';
        rosterBtn.disabled = true;
        stopBtn.style.display = 'flex';
        stopBtn.disabled = state.abortRequested;
        stopSubEl.textContent = state.abortRequested
          ? '正在等待当前请求结束并汇总结果...'
          : state.stage1State === 'active' ? '停止读取，不生成快照' : '停止并保留已完成部分';
      } else {
        stopBtn.style.display = 'none';
        collectBtn.style.display = 'flex';
        rosterBtn.disabled = false;
        collectBtn.disabled = false;
        collectBtn.classList.remove('is-primary', 'is-done');
        if (hasSnapshot) {
          collectBtn.classList.add('is-done');
          collectNumEl.innerHTML = ICONS.stepCheck;
          collectLabelEl.textContent = '重新采集数据';
          const estSec = state.probeCount > 0 ? Math.max(1, Math.round(state.probeCount * 1.15)) : 0;
          collectSubEl.textContent = estSec > 0
            ? `覆盖采集 ${state.probeCount} 位 · 约 ${estSec} 秒`
            : '重新同步账号练度与背包库存';
          collectIconEl.innerHTML = ICONS.refresh;
          rosterLabelEl.textContent = '重新读取名单';
        } else if (state.rosterQuery) {
          const pendingCount = getPendingTargets().length;
          const reusedCount = Math.max(0, state.probeCount - pendingCount);
          collectBtn.classList.add('is-primary');
          collectBtn.disabled = !state.probeCount;
          collectNumEl.textContent = '1';
          if (!state.probeCount) {
            collectLabelEl.textContent = '开始采集材料';
            collectSubEl.textContent = '请先勾选需要采集的代理人';
          } else if (pendingCount === 0 && hasCachedInventory()) {
            collectLabelEl.textContent = '更新快照数据';
            collectSubEl.textContent = `复用已采 ${state.probeCount} 位，无需重新请求`;
          } else if (reusedCount > 0) {
            const estSec = Math.max(1, Math.round(pendingCount * 1.15));
            collectLabelEl.textContent = '补采新增材料';
            collectSubEl.textContent = `补采 ${pendingCount} 位 · 复用 ${reusedCount} 位 · 约 ${estSec} 秒`;
          } else {
            const estSec = Math.max(1, Math.round(state.probeCount * 1.15));
            collectLabelEl.textContent = '开始采集材料';
            collectSubEl.textContent = `共 ${state.probeCount} 位 · 约 ${estSec} 秒`;
          }
          collectIconEl.innerHTML = ICONS.collect;
          rosterLabelEl.textContent = '重新读取名单';
        } else {
          collectBtn.classList.add('is-primary');
          collectNumEl.textContent = '1';
          collectLabelEl.textContent = '采集快照数据';
          collectSubEl.textContent = '自动读取练度并采集材料';
          collectIconEl.innerHTML = ICONS.collect;
          rosterLabelEl.textContent = '先读名单 / 加选';
        }
      }

      copyBtn.classList.remove('is-primary', 'is-copied');
      if (!state.running && hasSnapshot) {
        copyBtn.disabled = false;
        if (state.copiedOnce) {
          copyBtn.classList.add('is-copied');
          copyNumEl.innerHTML = ICONS.stepCheck;
          copyLabelEl.textContent = '已复制至剪贴板';
          copySubEl.textContent = `快照 ${state.lastMeta ? state.lastMeta.kb : ''} KB · 可随时再次点击复制`;
          copyIconEl.innerHTML = ICONS.copy;
        } else {
          copyBtn.classList.add('is-primary');
          copyNumEl.textContent = '2';
          copyLabelEl.textContent = '复制快照 JSON';
          copySubEl.textContent = `已就绪 ${state.lastMeta ? state.lastMeta.kb : ''} KB · 点击复制`;
          copyIconEl.innerHTML = ICONS.copy;
        }
      } else {
        copyBtn.disabled = true;
        copyNumEl.textContent = '2';
        copyLabelEl.textContent = '复制快照 JSON';
        copySubEl.textContent = state.running ? '等待步骤 1 采集完成后启用' : '完成步骤 1 采集后启用';
        copyIconEl.innerHTML = ICONS.copy;
      }

      downloadBtn.disabled = state.running || !hasSnapshot;
      downloadLabelEl.textContent = '下载 JSON';
      downloadBtn.title = (!state.running && hasSnapshot && state.lastMeta)
        ? `导出本地 JSON 文件（${state.lastMeta.kb} KB）`
        : '导出本地 JSON 文件';

      syncPipelineUI();
      syncProbeHeaderBadge();
    }

    function updateSummaryAndCounts() {
      const unlocked = getUnlockedAvatars();
      const sCnt = unlocked.filter((a) => a.rarity === 'S').length;
      const aCnt = unlocked.filter((a) => a.rarity === 'A').length;
      const unmaxCnt = unlocked.filter((a) => isAgentUnmaxed(a, state.weaponMap)).length;
      const lockedCnt = state.avatars.length - unlocked.length;

      let ownedSigCnt = 0;
      let bagSigCnt = 0;
      for (const av of unlocked) {
        const st = resolveSignatureStatus(av, state.weaponMap);
        if (st.sigOwned) ownedSigCnt += 1;
        if (st.kind === 'owned_unequipped_sig') bagSigCnt += 1;
      }

      if (state.avatars.length > 0) {
        statOwnedEl.innerHTML = `${unlocked.length}<span class="stb-stat-unit">位</span>`;
        statTotalSubEl.textContent = `图鉴总计 ${state.avatars.length} 位`;
        statRarityEl.innerHTML = `<span class="stb-stat-s">S ${sCnt}</span><span class="stb-stat-sep">/</span><span class="stb-stat-a">A ${aCnt}</span>`;
        statSigEl.innerHTML = `<span class="${bagSigCnt > 0 ? 'stb-stat-cyan' : ''}">${ownedSigCnt}</span><span class="stb-stat-unit">把</span>`;
        statSigSubEl.textContent = bagSigCnt > 0 ? `含仓库未装备 ${bagSigCnt} 把` : '含仓库未装备记录';
        statUnmaxEl.innerHTML = `<span class="${unmaxCnt > 0 ? 'stb-stat-amber' : ''}">${unmaxCnt}</span><span class="stb-stat-unit">位</span>`;
        previewTitleEl.textContent = state.filterMode === 'locked' && !state.running && !state.lastJson
          ? '可加选未拥有代理人（含预告）'
          : `代理人练度一览 · 共 ${unlocked.length} 位已拥有`;
      } else {
        statOwnedEl.innerHTML = '<span class="stb-stat-muted">--</span>';
        statTotalSubEl.textContent = '等待采集';
        statRarityEl.innerHTML = '<span class="stb-stat-muted">--</span>';
        statSigEl.innerHTML = '<span class="stb-stat-muted">--</span>';
        statSigSubEl.textContent = '含仓库未装备';
        statUnmaxEl.innerHTML = '<span class="stb-stat-muted">--</span>';
        previewTitleEl.textContent = '代理人练度一览 · 等待读取名单';
      }

      const labels = state.avatars.length > 0
        ? {
            unlocked: `已拥有 (${unlocked.length})`,
            S: `S 级 (${sCnt})`,
            A: `A 级 (${aCnt})`,
            unmaxed: `未满级 (${unmaxCnt})`,
            locked: `未拥有 (${lockedCnt})`,
          }
        : {
            unlocked: '已拥有',
            S: 'S 级',
            A: 'A 级',
            unmaxed: '未满级',
            locked: '未拥有',
          };

      filterPillsEl.querySelectorAll('.stb-pill').forEach((btn) => {
        const key = btn.dataset.filter;
        btn.textContent = labels[key] || btn.textContent;
        btn.classList.toggle('active', key === state.filterMode);
      });
    }

    function getVisibleAvatars() {
      const kw = (searchEl.value || '').trim().toLowerCase();
      const filtered = state.avatars.filter((av) => {
        if (state.filterMode === 'unlocked' && !av.unlocked) return false;
        if (state.filterMode === 'S' && (!av.unlocked || av.rarity !== 'S')) return false;
        if (state.filterMode === 'A' && (!av.unlocked || av.rarity !== 'A')) return false;
        if (state.filterMode === 'unmaxed' && !isAgentUnmaxed(av, state.weaponMap)) return false;
        if (state.filterMode === 'locked' && av.unlocked) return false;
        if (kw) {
          const sigInfo = av.signature_weapon_id ? state.weaponMap.get(av.signature_weapon_id) : null;
          const elMeta = ELEMENT_META[av.element_type];
          const profName = PROFESSION_LABELS[av.profession] || '';
          const hay = [
            av.name,
            av.full_name || '',
            (elMeta && elMeta.name) || '',
            profName,
            (sigInfo && sigInfo.name) || '',
            (av.equipped_weapon && av.equipped_weapon.name) || '',
          ].join(' ').toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      });
      if (state.filterMode === 'locked') {
        const direction = state.lockedSortAsc ? 1 : -1;
        return filtered.sort((left, right) => direction * (left.avatar_id - right.avatar_id));
      }
      filtered.sort((a, b) => {
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        if (a.level !== b.level) return state.sortAsc ? (a.level - b.level) : (b.level - a.level);
        if (a.rarity !== b.rarity) return a.rarity === 'S' ? -1 : 1;
        return a.avatar_id - b.avatar_id;
      });
      return filtered;
    }

    function buildProbeBadgeHtml(avatarId, catalogMode = isCatalogProbeMode()) {
      if (state.probingAvatarId === avatarId) {
        return `<span class="stb-badge stb-b-probing">${ICONS.spinnerXs}<span>采集中</span></span>`;
      }
      if (state.probedIds.has(avatarId)) {
        return `<span class="stb-badge stb-b-probed">${ICONS.checkXs}<span>已采</span></span>`;
      }
      if (!state.running && state.lastJson && catalogMode && CATALOG_KNOWN_IDS.has(avatarId)) {
        return '<span class="stb-badge stb-b-builtin" title="插件内置静态游戏库已覆盖该角色核心映射与推荐目标">内置映射</span>';
      }
      return '';
    }

    function updateCardProbeStateInPlace(avatarId) {
      const card = listEl.querySelector(`.stb-av-card[data-avatar-id="${avatarId}"]`);
      if (!card) return;
      card.classList.toggle('is-probing', state.probingAvatarId === avatarId);
      const slot = card.querySelector('.stb-probe-slot');
      if (slot) slot.innerHTML = buildProbeBadgeHtml(avatarId);
    }

    function renderAvatarList() {
      const locked = state.filterMode === 'locked';
      const ascending = locked ? state.lockedSortAsc : state.sortAsc;
      const sortLabel = `${locked ? '编号' : '等级'}${ascending ? '升序' : '降序'}`;
      sortBtn.innerHTML = `${ascending ? ICONS.sortAsc : ICONS.sortDesc}<span>${sortLabel}</span>`;
      updateSummaryAndCounts();
      syncProbeHeaderBadge();
      syncExtraTools();
      const visible = getVisibleAvatars();
      listEl.innerHTML = '';

      if (state.avatars.length === 0) {
        listEl.innerHTML = `
          <div class="stb-empty-state">
            <span class="stb-empty-icon">${ICONS.database}</span>
            <div class="stb-empty-title">${state.running ? '正在读取代理人名单…' : '尚未采集代理人数据'}</div>
            <div class="stb-empty-sub">点击左侧步骤 1「采集快照数据」直接采集，或点击「先读名单 / 加选未拥有」勾选未拥有及预告代理人后再采集。</div>
          </div>
        `;
        return;
      }
      if (visible.length === 0) {
        listEl.innerHTML = '<div class="stb-empty-state"><div class="stb-empty-sub">当前筛选条件下无匹配代理人。</div></div>';
        return;
      }

      const catalogMode = isCatalogProbeMode();
      const frag = document.createDocumentFragment();
      for (const av of visible) {
        const card = document.createElement('div');
        const rarityCardCls = av.rarity === 'S' ? 'is-s' : (av.rarity === 'A' ? 'is-a' : '');
        const probingCls = state.probingAvatarId === av.avatar_id ? ' is-probing' : '';
        card.className = `stb-av-card ${rarityCardCls}${av.unlocked ? '' : ' is-locked'}${probingCls}`.trim();
        card.dataset.avatarId = String(av.avatar_id);

        const rarityCls = av.rarity === 'S' ? 'stb-b-s' : 'stb-b-a';
        const elMeta = ELEMENT_META[av.element_type] || null;
        const profName = PROFESSION_LABELS[av.profession] || '';
        let metaHtml = '';
        if (elMeta || profName) {
          const dotHtml = elMeta
            ? `<span class="stb-el-dot" style="background:${elMeta.color};"></span>`
            : '';
          const parts = [elMeta ? elMeta.name : '', profName].filter(Boolean).join(' · ');
          metaHtml = `<span class="stb-badge stb-b-meta">${dotHtml}${escapeHtml(parts)}</span>`;
        }

        const rankCls = av.rank >= 6 ? 'stb-b-rank-max' : 'stb-b-rank';
        const rankHtml = av.unlocked ? `<span class="stb-badge ${rankCls}">${av.rank}影</span>` : '';
        let recBadgeHtml = '';
        if (av.recommended_skills && Object.keys(av.recommended_skills).length > 0) {
          const recParts = NORMAL_SKILL_ITEMS.map((item) => `${item.short}${av.recommended_skills[item.type] || 1}`);
          const recTitle = `${av.recommended_plan_name || '官网推荐方案'}：${recParts.join(' / ')}`;
          recBadgeHtml = `<span class="stb-badge stb-b-rec" title="${escapeHtml(recTitle)}">官网推荐</span>`;
        }

        const cap = avatarCapFromPromotes(av.promotes);
        let lvHtml = '';
        let coreHtml = '';
        let skillsHtml = '';

        if (av.unlocked) {
          if (av.level >= 60) {
            lvHtml = '<span class="stb-badge stb-b-lv-max">Lv.60 满级</span>';
          } else if (av.level === cap && cap < 60) {
            lvHtml = `<span class="stb-badge stb-b-lv-cap">Lv.${av.level}/${cap} 待突破</span>`;
          } else {
            lvHtml = `<span class="stb-badge stb-b-lv-mid">Lv.${av.level}/${cap}</span>`;
          }

          const coreNum = (av.skills && av.skills[5]) || 1;
          const coreChar = CORE_LABELS[coreNum] || '0';
          coreHtml = `<span class="stb-badge ${coreNum >= 7 ? 'stb-b-core-max' : 'stb-b-core-mid'}">核心 ${coreChar}</span>`;

          const chips = NORMAL_SKILL_ITEMS.map((item) => {
            const baseLv = stripMindscapeBonus((av.skills && av.skills[item.type]) || 1, av.rank);
            const highCls = baseLv >= 11 ? ' is-high' : '';
            return `<span class="stb-skill-chip${highCls}" title="${item.name}基础等级 ${baseLv}"><span class="stb-skill-k">${item.short}</span><span class="stb-skill-v">${baseLv}</span></span>`;
          }).join('');
          skillsHtml = `<div class="stb-skill-chips">${chips}</div>`;
        } else {
          lvHtml = `<span class="stb-badge stb-b-locked">${av.is_teaser ? '版本预告' : '未拥有'}</span>`;
        }

        const sigSt = resolveSignatureStatus(av, state.weaponMap);
        let wpHtml = '';
        if (sigSt.kind === 'equipped_sig') {
          const tagCls = sigSt.maxed ? 'stb-wp-tag-eq-max' : 'stb-wp-tag-eq-low';
          wpHtml = `
            <div class="stb-wp-line">
              <span class="stb-wp-tag ${tagCls}">专属音擎·已装</span>
              <span class="stb-wp-detail">${escapeHtml(sigSt.sigName)} ${escapeHtml(sigSt.lvText)}</span>
            </div>
          `;
        } else if (sigSt.kind === 'owned_unequipped_sig') {
          const curNote = sigSt.eqDetail
            ? `当前装备 ${escapeHtml(sigSt.eqDetail.summary)}`
            : '当前未装备音擎';
          wpHtml = `
            <div class="stb-wp-line">
              <span class="stb-wp-tag stb-wp-tag-bag">专属音擎·仓库持有</span>
              <span class="stb-wp-detail">${escapeHtml(sigSt.sigName)} ${escapeHtml(sigSt.lvText)}</span>
              <span class="stb-wp-extra">（${curNote}）</span>
            </div>
          `;
        } else if (av.unlocked) {
          const sigLabel = sigSt.sigName ? `${escapeHtml(sigSt.sigName)}` : '无专属音擎记录';
          const curNote = sigSt.eqDetail
            ? `当前装备 ${escapeHtml(sigSt.eqDetail.summary)}`
            : '当前未装备音擎';
          wpHtml = `
            <div class="stb-wp-line">
              <span class="stb-wp-tag stb-wp-tag-miss">未持有专属音擎</span>
              <span class="stb-wp-detail">${sigLabel}</span>
              <span class="stb-wp-extra">· ${curNote}</span>
            </div>
          `;
        } else {
          const lockedHint = catalogMode
            ? (CATALOG_KNOWN_IDS.has(av.avatar_id)
                ? '内置静态库已覆盖核心映射与官网推荐，勾选可实采最新数据'
                : '未收录的新版本代理人，采集时将自动补采映射与推荐方案')
            : '勾选后采集核心材料与库存，不会自动加入培养计划';
          wpHtml = `
            <div class="stb-wp-line">
              <span class="stb-wp-extra">${lockedHint}</span>
            </div>
          `;
        }

        const probeBadgeHtml = buildProbeBadgeHtml(av.avatar_id, catalogMode);

        card.innerHTML = `
          <div class="stb-av-row1">
            <div class="stb-av-ident">
              ${av.unlocked ? '' : `<label class="stb-extra-choice">
                <input type="checkbox" data-extra-id="${av.avatar_id}" aria-label="采集${escapeHtml(av.name)}"
                  ${state.extraIds.has(av.avatar_id) ? 'checked' : ''} ${state.running ? 'disabled' : ''}>采集
              </label>`}
              <span class="stb-badge ${rarityCls}">${escapeHtml(av.rarity || '?')}</span>
              <span class="stb-av-name">${escapeHtml(av.name)}</span>
              ${metaHtml}
              ${rankHtml}
              ${recBadgeHtml}
            </div>
            <div class="stb-av-right">
              <span class="stb-probe-slot">${probeBadgeHtml}</span>
              ${lvHtml}
              ${coreHtml}
            </div>
          </div>
          <div class="stb-av-row2">
            ${skillsHtml}
            ${wpHtml}
          </div>
        `;
        frag.appendChild(card);
      }
      listEl.appendChild(frag);
    }

    // ─── 事件绑定 ──────────────────────────────────────────

    syncScopeControl();
    fab.addEventListener('click', () => panel.classList.toggle('open'));
    panel.querySelector('#stb-close-btn').addEventListener('click', () => panel.classList.remove('open'));
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && panel.classList.contains('open')) {
          panel.classList.remove('open');
        }
      });
    }

    searchEl.addEventListener('input', () => {
      searchClearBtn.classList.toggle('show', Boolean(searchEl.value));
      renderAvatarList();
    });
    searchClearBtn.addEventListener('click', () => {
      searchEl.value = '';
      searchClearBtn.classList.remove('show');
      renderAvatarList();
      searchEl.focus();
    });

    filterPillsEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('.stb-pill');
      if (!btn || !btn.dataset.filter) return;
      state.filterMode = btn.dataset.filter;
      listEl.scrollTop = 0;
      renderAvatarList();
      if (state.filterMode === 'locked' && !state.rosterQuery && state.stage1State !== 'error') {
        await runWorkflow('roster');
      }
    });

    listEl.addEventListener('change', event => {
      const input = event.target;
      if (state.running || !input.dataset.extraId) return;
      const id = Number(input.dataset.extraId);
      if (input.checked) state.extraIds.add(id);
      else state.extraIds.delete(id);
      selectionChanged();
    });

    extraAll.addEventListener('click', () => {
      if (state.running || state.filterMode !== 'locked') return;
      const previousSize = state.extraIds.size;
      for (const avatar of getVisibleAvatars()) state.extraIds.add(avatar.avatar_id);
      if (previousSize !== state.extraIds.size) selectionChanged();
    });

    extraClear.addEventListener('click', () => {
      if (state.running || !state.extraIds.size) return;
      state.extraIds.clear();
      selectionChanged();
    });

    scopeGroupEl.addEventListener('click', (event) => {
      const target = event && event.target;
      const btn = target && typeof target.closest === 'function' ? target.closest('.stb-scope-btn') : null;
      if (!btn || !btn.dataset.scope || state.running) return;
      setCollectScope(btn.dataset.scope);
    });

    sortBtn.addEventListener('click', () => {
      if (state.filterMode === 'locked') state.lockedSortAsc = !state.lockedSortAsc;
      else state.sortAsc = !state.sortAsc;
      listEl.scrollTop = 0;
      renderAvatarList();
    });

    stopBtn.addEventListener('click', () => {
      if (!state.running) return;
      state.abortRequested = true;
      syncRelayButtons();
      setStatus('正在停止采集，等待当前请求完成后汇总已采集结果...', 'working');
    });

    async function runWorkflow(mode = 'auto') {
      if (state.running) return;
      const shouldCollectOnly = mode === 'collect' || (mode === 'auto' && Boolean(state.rosterQuery && !state.lastJson));
      const shouldReadOnly = mode === 'roster';
      state.running = true;
      state.abortRequested = false;
      resetSnapshot({ clearCache: !shouldCollectOnly });
      try {
        if (shouldCollectOnly) {
          await collectMaterials();
        } else if (shouldReadOnly) {
          await readRoster({ switchToLocked: true });
        } else {
          const rosterRes = await readRoster({ switchToLocked: false });
          if (!state.abortRequested && state.rosterQuery && !(rosterRes && rosterRes.roleSwitched)) {
            if (state.probeCount === 0) {
              const hasLocked = state.avatars.some((avatar) => !avatar.unlocked);
              if (hasLocked) state.filterMode = 'locked';
              setStatus('暂无已拥有的代理人，请在「未拥有」中勾选需要采集的代理人。', 'warn');
            } else {
              renderAvatarList();
              await collectMaterials();
            }
          }
        }
      } catch (err) {
        const reading = state.stage1State === 'active';
        if (reading) {
          state.stage1State = 'error';
          state.stage1Detail = '读取失败';
        } else {
          state.stage2State = 'error';
          state.stage2Detail = '采集异常中断';
        }
        setStatus(`${reading ? '读取' : '采集'}失败：${err.message || err}`, 'error');
      } finally {
        state.running = false;
        state.abortRequested = false;
        syncRelayButtons();
        renderAvatarList();
      }
    }

    collectBtn.addEventListener('click', () => runWorkflow('auto'));
    rosterBtn.addEventListener('click', () => runWorkflow('roster'));

    async function readRoster({ switchToLocked = true, _retryDepth = 0 } = {}) {
      state.rosterQuery = '';
      state.avatars = [];
      state.weapons = [];
      state.weaponMap.clear();
      state.materialCache = createMaterialCache();
      state.probedIds.clear();
      state.probeCount = 0;
      rolePill.textContent = '正在读取账号';
      rolePill.classList.remove('is-ready');
      state.stage1State = 'active';
      state.stage1Detail = '正在识别账号并读取代理人列表...';
      state.stage2State = 'pending';
      state.stage2Detail = switchToLocked ? '确认采集范围后开始' : '读取完成后自动衔接执行';
      state.progressPct = 4;
      state.progressText = '阶段 1/2';
      syncRelayButtons();
      renderAvatarList();

      const handleStage1RoleSwitch = async () => {
        if (_retryDepth < 2) {
          await readRoster({ switchToLocked: true, _retryDepth: _retryDepth + 1 });
          if (state.rosterQuery) setStatus('账号或区服已变更，已更新名单。请重新确认采集范围。', 'warn');
          return { roleSwitched: true };
        }
        state.rosterQuery = '';
        state.avatars = [];
        state.weapons = [];
        state.weaponMap.clear();
        state.stage1State = 'stopped';
        state.stage1Detail = '账号频繁变更，已停止';
        setStatus('账号或区服频繁变更，已停止读取，请确认当前账号后重试。', 'warn');
        return { roleSwitched: true };
      };

      try {
        // ── 阶段 1：读取账号、代理人练度与音擎仓库 ──
        setStatus('阶段 1：正在识别绝区零账号并读取全量代理人列表...', 'working');
        const role = await resolveRole();
        const q = roleQuery(role);
        const cachedData = entry => !state.hasReadOnce && entry && roleQuery(entry) === q && entry.data;
        if (state.abortRequested) return { roleSwitched: false };
        let basicEntries;
        try {
          basicEntries = await readBasicEntries(q, cachedData(captured.basicList));
        } catch (err) {
          if (!state.abortRequested && roleQuery(await resolveRole()) !== q) {
            return await handleStage1RoleSwitch();
          }
          throw err;
        }
        if (state.abortRequested) return { roleSwitched: false };
        if (roleQuery(await resolveRole()) !== q) {
          return await handleStage1RoleSwitch();
        }
        const unlockedIds = basicEntries
          .filter((e) => e.unlocked && e.avatar && e.avatar.id)
          .map((e) => Number(e.avatar.id));

        const detailMap = new Map();
        for (let i = 0; i < unlockedIds.length; i += 10) {
          if (state.abortRequested) break;
          if (roleQuery(await resolveRole()) !== q) {
            return await handleStage1RoleSwitch();
          }
          const chunk = unlockedIds.slice(i, i + 10);
          const doneNum = Math.min(i + chunk.length, unlockedIds.length);
          state.stage1Detail = `正在读取代理人详细练度 (${doneNum}/${unlockedIds.length})`;
          state.progressPct = 6 + Math.round((doneNum / Math.max(1, unlockedIds.length)) * 8);
          state.progressText = `阶段 1 · ${doneNum}/${unlockedIds.length}`;
          syncPipelineUI();
          setStatus(`阶段 1：正在读取已拥有代理人详细练度 (${doneNum} / ${unlockedIds.length})...`, 'working');

          let detData;
          try {
            detData = await apiRequest(
              `https://${API_HOST_LIST}/event/nap_cultivate_tool/user/batch_avatar_detail_v2?${q}`,
              'POST',
              {
                avatar_list: chunk.map((id) => ({
                  avatar_id: id,
                  is_teaser: false,
                  teaser_need_weapon: false,
                  teaser_sp_skill: false,
                })),
              }
            );
          } catch (err) {
            if (!state.abortRequested && roleQuery(await resolveRole()) !== q) {
              return await handleStage1RoleSwitch();
            }
            throw err;
          }
          if (state.abortRequested) break;
          if (roleQuery(await resolveRole()) !== q) {
            return await handleStage1RoleSwitch();
          }
          for (const item of (detData && detData.list) || []) {
            if (item && item.avatar && item.avatar.id) {
              detailMap.set(Number(item.avatar.id), item);
            }
          }
          if (i + 10 < unlockedIds.length && !state.abortRequested) await sleep(350);
        }

        if (state.abortRequested) return { roleSwitched: false };
        if (roleQuery(await resolveRole()) !== q) {
          return await handleStage1RoleSwitch();
        }

        state.stage1Detail = '正在读取音擎目录与仓库记录...';
        state.progressPct = 15;
        syncPipelineUI();
        setStatus('阶段 1：正在读取音擎目录与仓库持有记录...', 'working');

        let itemData;
        try {
          itemData = cachedData(captured.itemList) || await apiRequest(
            `https://${API_HOST_LIST}/event/nap_cultivate_tool/user/item_list?avatar_id=1011&${q}`
          );
        } catch (err) {
          if (!state.abortRequested && roleQuery(await resolveRole()) !== q) {
            return await handleStage1RoleSwitch();
          }
          throw err;
        }
        if (state.abortRequested) return { roleSwitched: false };
        if (roleQuery(await resolveRole()) !== q) {
          return await handleStage1RoleSwitch();
        }

        const avatars = [];
        for (const entry of basicEntries) {
          const det = detailMap.get(Number(entry.avatar.id));
          const av = det?.avatar || entry.avatar;
          const skills = {};
          for (const sk of av.skills || []) {
            if (sk.skill_type !== undefined && sk.level !== undefined) {
              skills[Number(sk.skill_type)] = Number(sk.level);
            }
          }
          const wp = det && det.weapon;
          const rec = extractRecommendedPlan(det);
          const summary = avatarSummary(entry, det);
          // 仅导出已解锁、非预告代理人的实装驱动盘；未采集（undefined）省略字段，确认空盘保留 []
          const driveDiscs = summary.unlocked && !summary.is_teaser ? readDriveDiscs(det?.equip) : undefined;
          avatars.push({
            ...summary,
            skills,
            ...(driveDiscs !== undefined ? { drive_discs: driveDiscs } : {}),
            ...(Object.keys(rec.recommended_skills).length > 0
              ? {
                  recommended_skills: rec.recommended_skills,
                  recommended_plan_name: rec.recommended_plan_name,
                }
              : {}),
            equipped_weapon: wp && wp.id
              ? {
                  weapon_id: Number(wp.id),
                  name: String(wp.name || ''),
                  rarity: String(wp.rarity || ''),
                  profession: Number(wp.profession || 0),
                  level: Number(wp.level || 0),
                  star: Number(wp.star || 1),
                }
              : null,
          });
        }
        state.avatars = avatars;

        state.weapons = ((itemData && itemData.weapon) || []).map((w) => ({
          weapon_id: Number(w.id || 0),
          name: String(w.name || ''),
          rarity: String(w.rarity || ''),
          profession: Number(w.profession || 0),
          owned: (w.user_weapon_info || []).map((uw) => ({
            level: Number(uw.level || 0),
            promotes: Number(uw.promotes || 0),
          })),
        }));
        state.weaponMap = new Map(state.weapons.map((w) => [w.weapon_id, w]));
        state.hasReadOnce = true;

        const locked = avatars.filter(avatar => !avatar.unlocked);
        restoreExtraIds(role, locked);
        state.rosterQuery = q;
        if (switchToLocked) {
          state.filterMode = locked.length ? 'locked' : 'unlocked';
        } else if (state.filterMode === 'locked' && !locked.length) {
          state.filterMode = 'unlocked';
        }
        searchEl.value = '';
        searchClearBtn.classList.remove('show');
        listEl.scrollTop = 0;
        const roleName = role.nickname || `UID ${role.uid.slice(-4)}`;
        rolePill.textContent = role.level ? `${roleName} · Lv.${role.level}` : roleName;
        rolePill.classList.add('is-ready');

        state.stage1State = 'done';
        state.stage1Detail = `已拥有 ${unlockedIds.length} 位 · 未拥有 ${locked.length} 位`;
        prepareSelection();
        if (switchToLocked) {
          const hint = state.extraIds.size
            ? `已恢复上次加选的 ${state.extraIds.size} 位代理人。`
            : locked.length ? '可在「未拥有」中加选，留空则只采集已拥有。' : '已拥有全部代理人。';
          setStatus(`${hint}确认后点击「开始采集材料」。`);
        }
        return { roleSwitched: false };
      } finally {
        if (!state.rosterQuery) rolePill.textContent = '未读取账号';
        if (state.abortRequested) {
          state.stage1State = 'stopped';
          state.stage1Detail = '读取已停止';
          setStatus('已停止读取，未生成快照。', 'warn');
        }
      }
    }

    async function collectMaterials() {
      try {
        state.stage2State = 'active';
        state.stage2Detail = '正在核对账号与区服...';
        state.progressPct = 15;
        state.progressText = '阶段 2/2';
        syncRelayButtons();
        setStatus('正在核对账号与区服...', 'working');
        const role = await resolveRole();
        const q = roleQuery(role);
        if (q !== state.rosterQuery) {
          await readRoster({ switchToLocked: true });
          if (state.rosterQuery) setStatus('账号或区服已变更，已更新名单。请重新确认采集范围。', 'warn');
          return;
        }
        const targets = getTargetAvatars();
        const issues = [];

        if (targets.length === 0) {
          state.stage2State = 'error';
          state.stage2Detail = '暂无可采集的代理人';
          setStatus('暂无已拥有的代理人，请在「未拥有」中勾选需要采集的代理人。', 'warn');
          return;
        }

        if (state.materialCache.query !== q) {
          state.materialCache = createMaterialCache();
          state.materialCache.query = q;
        }
        const cache = state.materialCache;
        syncProbedIdsFromCache();

        const catalogMode = isCatalogProbeMode();
        const pendingTargets = targets.filter((av) => !cache.completeIds.has(av.avatar_id));
        const reusedCount = targets.length - pendingTargets.length;

        // 为未收录的新角色或手动加选的未拥有/预告角色按批补读官网推荐技能方案（每 10 位仅 1 次批量请求；普通非零 retcode 不阻塞主采集，致命错误/429/风控立即中止阶段 2）
        const pendingExtraDetails = targets.filter(
          (av) =>
            !av.unlocked
            && !cache.extraDetailFetchedIds.has(av.avatar_id)
            && (!catalogMode || !CATALOG_KNOWN_IDS.has(av.avatar_id) || state.extraIds.has(av.avatar_id))
        );
        let fatalStage2Error = null;
        let consecutiveFailures = 0;

        for (let i = 0; i < pendingExtraDetails.length && !state.abortRequested; i += 10) {
          const roleBefore = await resolveRole();
          if (roleQuery(roleBefore) !== state.rosterQuery) {
            await readRoster({ switchToLocked: true });
            if (state.rosterQuery) setStatus('账号或区服已变更，已更新名单。请重新确认采集范围。', 'warn');
            return;
          }
          const chunk = pendingExtraDetails.slice(i, i + 10);
          let detData = null;
          let extraBatchErr = null;
          try {
            detData = await apiRequest(
              `https://${API_HOST_LIST}/event/nap_cultivate_tool/user/batch_avatar_detail_v2?${q}`,
              'POST',
              {
                avatar_list: chunk.map((av) => ({
                  avatar_id: av.avatar_id,
                  is_teaser: Boolean(av.is_teaser),
                  teaser_need_weapon: false,
                  teaser_sp_skill: false,
                })),
              }
            );
          } catch (err) {
            extraBatchErr = err || new Error('补读推荐方案接口异常');
          }
          const roleAfter = await resolveRole();
          if (roleQuery(roleAfter) !== state.rosterQuery) {
            await readRoster({ switchToLocked: true });
            if (state.rosterQuery) setStatus('账号或区服已变更，已更新名单。请重新确认采集范围。', 'warn');
            return;
          }
          if (extraBatchErr) {
            if (!extraBatchErr.retcode) {
              fatalStage2Error = extraBatchErr;
              issues.push(`补读推荐方案失败：${extraBatchErr.message || '接口异常'}`);
              break;
            }
            consecutiveFailures += 1;
            if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
              fatalStage2Error = new Error(`连续 ${consecutiveFailures} 次接口异常，已中止后续请求以规避风控`);
              issues.push(fatalStage2Error.message);
              break;
            }
            continue;
          }
          consecutiveFailures = 0;
          if (detData) {
            const detById = new Map();
            for (const item of detData.list || []) {
              if (item && item.avatar && item.avatar.id) {
                detById.set(Number(item.avatar.id), item);
              }
            }
            for (const av of chunk) {
              if (!detById.has(av.avatar_id)) continue;
              cache.extraDetailFetchedIds.add(av.avatar_id);
              const detItem = detById.get(av.avatar_id);
              if (detItem && detItem.avatar && detItem.avatar.signature_weapon_id && !av.signature_weapon_id) {
                av.signature_weapon_id = Number(detItem.avatar.signature_weapon_id);
              }
              const rec = extractRecommendedPlan(detItem);
              if (Object.keys(rec.recommended_skills).length > 0) {
                av.recommended_skills = rec.recommended_skills;
                av.recommended_plan_name = rec.recommended_plan_name;
              }
            }
          }
          if (i + 10 < pendingExtraDetails.length && !state.abortRequested) await sleep(350);
        }
        const builtinNames = {
          '10': '丁尼',
          '300001': '见习调查员记录',
          '300002': '正式调查员记录',
          '300003': '资深调查员记录',
          '301001': '音擎蓄电池',
          '301002': '变频音擎电源',
          '301003': '音擎能源模块',
          '100941': '「仓鼠笼」访问器',
        };

        for (let i = 0; i < pendingTargets.length && !fatalStage2Error; i++) {
          if (i > 0 && !state.abortRequested) await sleep(850 + Math.floor(Math.random() * 350));
          if (state.abortRequested) break;
          const roleBeforeCalc = await resolveRole();
          if (roleQuery(roleBeforeCalc) !== state.rosterQuery) {
            state.probingAvatarId = 0;
            await readRoster({ switchToLocked: true });
            if (state.rosterQuery) setStatus('账号或区服已变更，已更新名单。请重新确认采集范围。', 'warn');
            return;
          }
          const av = pendingTargets[i];
          const prevProbing = state.probingAvatarId;
          state.probingAvatarId = av.avatar_id;
          if (prevProbing) updateCardProbeStateInPlace(prevProbing);
          updateCardProbeStateInPlace(av.avatar_id);

          const doneSoFar = reusedCount + i;
          const pct = Math.min(99, 15 + Math.round(((doneSoFar + 0.5) / targets.length) * 84));
          state.progressPct = pct;
          state.progressText = `${pct}%`;
          state.stage2Detail = `正在采集 ${doneSoFar + 1} / ${targets.length} · ${av.name}`;
          syncPipelineUI();
          syncProbeHeaderBadge();
          const level = av.unlocked ? `Lv.${av.level}` : (av.is_teaser ? '预告' : '未拥有');
          setStatus(`阶段 2：正在采集 ${doneSoFar + 1} / ${targets.length} · ${av.name}（${av.rarity} 级 · ${level}）的核心材料映射与背包库存...`, 'working');

          // 探针音擎优先选用专属音擎，确保三阶音擎组件库存与代理人特性对齐；严格排除预告角色
          const wpId = resolveProbeWeaponId(av);
          const isTeaser = Boolean(av.is_teaser);

          const payload = {
            avatar_id: av.avatar_id,
            avatar_current_level: 1,
            avatar_current_promotes: 1,
            avatar_level: 60,
            skills: [0, 1, 2, 3, 6].map((st) => ({ skill_type: st, init_level: 1, level: 12 }))
              .concat([{ skill_type: 5, init_level: 1, level: 7 }]),
          };
          if (isTeaser) payload.is_teaser = true;
          if (wpId && !isTeaser && (av.unlocked || av.signature_weapon_id || catalogMode)) {
            payload.weapon_info = {
              weapon_id: wpId,
              weapon_init_level: 0,
              weapon_promotes: 0,
              weapon_level: 60,
            };
          }

          let calcData = null;
          let calcErr = null;
          try {
            calcData = await apiRequest(
              `https://${API_HOST_CALC}/event/nap_cultivate_tool/user/avatar_calc?${q}`,
              'POST',
              payload,
              true
            );
          } catch (error) {
            calcErr = error || new Error('接口异常');
          }

          const roleAfterCalc = await resolveRole();
          if (roleQuery(roleAfterCalc) !== state.rosterQuery) {
            state.probingAvatarId = 0;
            await readRoster({ switchToLocked: true });
            if (state.rosterQuery) setStatus('账号或区服已变更，已更新名单。请重新确认采集范围。', 'warn');
            return;
          }

          if (calcErr) {
            state.probingAvatarId = 0;
            updateCardProbeStateInPlace(av.avatar_id);
            issues.push(`${av.name} 采集失败：${calcErr.message}`);
            if (!calcErr.retcode) break;
            consecutiveFailures += 1;
            if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
              issues.push(`连续 ${consecutiveFailures} 次接口异常，已中止后续请求以规避风控`);
              break;
            }
            continue;
          }
          consecutiveFailures = 0;

          if (payload.weapon_info && av.profession > 0) {
            cache.probedWeaponProfessions.add(av.profession);
          }

          const owns = (calcData && calcData.user_owns_materials) || {};
          for (const [k, v] of Object.entries(owns)) {
            cache.inventory[String(k)] = Number(v || 0);
          }
          for (const listKey of ['avatar_consume', 'skill_consume', 'weapon_consume', 'need_get']) {
            for (const m of (calcData && calcData[listKey]) || []) {
              if (m && m.id && m.name) {
                const sid = String(m.id);
                const cleanName = String(m.name).trim().replace(/:/g, '：');
                cache.itemNames[sid] = cleanName;
                if (sid in cache.inventory) {
                  cache.inventoryByName[cleanName] = cache.inventory[sid];
                }
              }
            }
          }
          for (const [sid, bname] of Object.entries(builtinNames)) {
            if (!cache.itemNames[sid]) cache.itemNames[sid] = bname;
            if (sid in cache.inventory) cache.inventoryByName[bname] = cache.inventory[sid];
          }

          // 官方 user_owns_materials 仅返回高阶经验记录，利用探针 consume - need_get 反推含低阶记录的高阶等效库存
          const needGetMap = new Map(
            ((calcData && calcData.need_get) || []).map((m) => [String(m.id), Number(m.cnt || 0)])
          );
          for (const [expId, expName, listKey] of [
            ['300003', '资深调查员记录', 'avatar_consume'],
            ['301003', '音擎能源模块', 'weapon_consume'],
          ]) {
            const consumed = ((calcData && calcData[listKey]) || [])
              .filter((m) => String(m.id) === expId)
              .reduce((acc, m) => acc + Number(m.cnt || 0), 0);
            if (consumed > 0 && needGetMap.has(expId)) {
              const effectiveOwned = Math.max(0, consumed - needGetMap.get(expId));
              if (effectiveOwned > (cache.inventory[expId] || 0)) {
                cache.inventory[expId] = effectiveOwned;
                cache.inventoryByName[expName] = effectiveOwned;
              }
            }
          }

          const mapping = classifyCoreMaterials(calcData && calcData.skill_consume);
          if (mapping.expert_name || mapping.weekly_name) cache.avatarMaterials[String(av.avatar_id)] = mapping;
          if (mapping.expert_name && mapping.weekly_name) {
            cache.completeIds.add(av.avatar_id);
            state.probedIds.add(av.avatar_id);
          } else {
            issues.push(`${av.name} 核心材料不完整`);
          }
          state.probingAvatarId = 0;
          updateCardProbeStateInPlace(av.avatar_id);

          const donePct = Math.min(100, 15 + Math.round(((doneSoFar + 1) / targets.length) * 85));
          state.progressPct = donePct;
          state.progressText = `${donePct}%`;
          syncPipelineUI();
          syncProbeHeaderBadge();
        }

        const targetIdSet = new Set(targets.map((av) => av.avatar_id));
        const avatarMaterials = {};
        for (const [aidStr, mapping] of Object.entries(cache.avatarMaterials)) {
          if (targetIdSet.has(Number(aidStr))) {
            avatarMaterials[aidStr] = mapping;
          }
        }
        const completedTargets = targets.filter((av) => cache.completeIds.has(av.avatar_id));
        const inventory = { ...cache.inventory };
        const inventoryByName = { ...cache.inventoryByName };
        const itemNames = { ...cache.itemNames };
        syncProbedIdsFromCache();

        if (catalogMode && !fatalStage2Error && !state.abortRequested && completedTargets.length === targets.length) {
          const requiredProfs = new Set(
            state.avatars
              .filter((av) => av.profession > 0 && !av.is_teaser)
              .map((av) => av.profession)
          );
          const missingWeaponProfs = [...requiredProfs].filter((p) => !cache.probedWeaponProfessions.has(p));
          if (missingWeaponProfs.length > 0) {
            const profNames = missingWeaponProfs.map((p) => PROFESSION_LABELS[p] || `特性#${p}`).join('、');
            issues.push(`缺少「${profNames}」音擎探针，对应音擎组件库存可能不完整`);
          }
        }

        if (completedTargets.length === 0 && !Object.keys(inventory).length) {
          state.stage2State = state.abortRequested ? 'stopped' : 'error';
          state.stage2Detail = '未生成快照';
          setStatus(
            issues.slice(-2).join('；') || '已停止采集，未生成快照。',
            state.abortRequested ? 'warn' : 'error'
          );
          return;
        }

        const maskedUid = role.uid.length >= 4 ? `***${role.uid.slice(-4)}` : role.uid;
        const exportedAt = formatLocalIsoTimestamp(new Date());
        const snapshot = {
          schema: SCHEMA_VERSION,
          exported_at: exportedAt,
          server: IS_GLOBAL ? 'global' : 'cn',
          weapon_policy: 'signature_only',
          role: {
            uid: maskedUid,
            region: role.region,
            nickname: role.nickname,
            level: role.level,
          },
          selected_avatar_ids: catalogMode
            ? getUnlockedAvatars()
                .filter((avatar) => CATALOG_KNOWN_IDS.has(avatar.avatar_id) || cache.completeIds.has(avatar.avatar_id))
                .map((avatar) => avatar.avatar_id)
            : completedTargets.filter((avatar) => avatar.unlocked).map((avatar) => avatar.avatar_id),
          avatars: state.avatars,
          weapons: state.weapons,
          inventory,
          inventory_by_name: inventoryByName,
          item_names: itemNames,
          avatar_materials: avatarMaterials,
        };

        const jsonText = JSON.stringify(snapshot);
        const kb = (jsonText.length / 1024).toFixed(1);
        const partial = issues.length > 0 || completedTargets.length < targets.length;
        state.lastJson = jsonText;
        state.lastMeta = {
          kb,
          avatars: state.avatars.length,
          inventory: Object.keys(inventory).length,
          mapped: completedTargets.length,
          partial,
        };
        PAGE_WIN.__stbLastSnapshotJson = jsonText;

        if (partial) {
          state.stage2State = 'stopped';
          state.stage2Detail = `部分完成 · 汇总 ${completedTargets.length}/${targets.length} 位映射`;
          state.progressPct = Math.round((completedTargets.length / targets.length) * 100);
          const reason = issues.slice(-2).join('；') || '已停止采集';
          setStatus(
            `${reason}。已采 ${completedTargets.length}/${targets.length} 位映射，可复制当前快照或重新采集。`,
            'warn'
          );
        } else {
          state.stage2State = 'done';
          state.stage2Detail = catalogMode
            ? `已完成 · ${completedTargets.length} 探针 / ${Object.keys(inventory).length} 项全游库存`
            : `已完成 · ${completedTargets.length} 位映射 / ${Object.keys(inventory).length} 项库存`;
          state.progressPct = 100;
          const reusedHint = reusedCount > 0 && pendingTargets.length === 0
            ? ' · 复用缓存'
            : (reusedCount > 0 ? ` · 补采 ${pendingTargets.length} / 复用 ${reusedCount}` : '');
          const summaryMsg = catalogMode
            ? `采集完成（${kb} KB${reusedHint}）：${state.avatars.length} 位代理人、${Object.keys(inventory).length} 项全游库存（${completedTargets.length} 探针已覆盖）。请点击步骤 2 复制快照。`
            : `采集完成（${kb} KB${reusedHint}）：${state.avatars.length} 位代理人、${Object.keys(inventory).length} 项库存、${completedTargets.length} 位核心映射。请点击步骤 2 复制快照。`;
          setStatus(summaryMsg, 'success');
        }
      } finally {
        state.probingAvatarId = 0;
      }
    }

    copyBtn.addEventListener('click', async () => {
      if (state.running || !state.lastJson) return;
      const ok = await copyToClipboard(state.lastJson);
      if (ok) {
        state.copiedOnce = true;
        syncRelayButtons();
        const kb = state.lastMeta ? `${state.lastMeta.kb} KB` : '';
        setStatus(
          `已复制至剪贴板（${kb}）。请切换至 OneDragon「自动配队」，点击「从剪贴板导入」。`,
          'success'
        );
      } else {
        setStatus('浏览器限制剪贴板写入，请点击「下载 JSON」导出快照。', 'error');
      }
    });

    downloadBtn.addEventListener('click', () => {
      if (state.running || !state.lastJson) return;
      const ts = formatLocalIsoTimestamp(new Date()).slice(0, 19).replace(/:/g, '-');
      const filename = `zzz-cultivate-snapshot-${ts}.json`;
      downloadJsonFile(state.lastJson, filename);
      setStatus(`已下载快照文件 ${filename}，可在 OneDragon「自动配队」中选择文件导入。`, 'success');
    });

    syncRelayButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectUI, { once: true });
  } else {
    injectUI();
  }
})();
