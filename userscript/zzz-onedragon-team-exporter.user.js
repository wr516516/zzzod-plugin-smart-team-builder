// ==UserScript==
// @name         绝区零 OneDragon 自动配队采集器（养成与驱动盘）
// @namespace    local.onedragon.smart-team-builder
// @version      1.2.2
// @description  从官方养成指南导出代理人、音擎、材料和已装备驱动盘。请停用原版采集器。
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
原作者为 lonelyman0108，原脚本为「绝区零 OneDragon 养成材料快照采集器」v0.4.0。
原项目 https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner
原脚本 https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner/blob/v0.4.0/userscript/zzz-onedragon-cultivate-exporter.user.js
本仓库在原版基础上增加了已装备驱动盘及主副词条的导出，并在采集前后核对账号和区服。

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
  const PAGE_WIN = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const IS_GLOBAL = location.hostname.includes('hoyolab.com');

  const textOf = v => ['number','string'].includes(typeof v) ? String(v).trim().slice(0, 80) : '';
  const intOf = v => /^\d+$/.test(String(v)) && Number.isSafeInteger(+v) ? +v : 0;
  function props(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 8).map(p => ({
      property_name: textOf(p.property_name || p.name), base: textOf(p.base ?? p.value),
      level: intOf(p.add ?? p.level)
    })).filter(p => p.property_name);
  }
  function discs(items) {
    const seen = new Set();
    if (!Array.isArray(items) || items.length > 6) throw Error('盘位数据缺失');
    return items.map(d => {
      const slot = intOf(d.equipment_type);
      if (!slot || slot > 6 || seen.has(slot) || !textOf(d.name) || !/^\d+$/.test(String(d.level))
          || +d.level > 15) throw Error('盘位异常');
      seen.add(slot);
      return {id:intOf(d.id), name:textOf(d.name), equipment_type:slot, rarity:textOf(d.rarity),
        level:intOf(d.level), equip_suit:{name:textOf(d.equip_suit?.name)},
        main_properties:props(d.main_properties), properties:props(d.properties)};
    }).sort((a,b) => a.equipment_type - b.equipment_type);
  }
  // 只读取已解锁代理人的实装盘，跳过攻略推荐和预发布内容。
  function attachDiscs(snapshot, details) {
    const owned = snapshot.avatars.filter(a => a.unlocked && !a.is_teaser);
    let checked = 0, pieces = 0;
    for (const avatar of owned) {
      const equip = details.get(avatar.avatar_id)?.equip;
      if (!Array.isArray(equip)) continue;
      try {
        const items = equip.filter(d => d && Object.keys(d).length &&
          !(d.equipment_type && !d.id && !d.name && d.level == null));
        avatar.drive_discs = discs(items);
        checked++;
        pieces += avatar.drive_discs.length;
      } catch {
        // 未采集与确定空盘分开记录。
      }
    }
    return '已装备驱动盘 ' + pieces + ' 件 · 已查 ' + checked + '/' + owned.length + ' 人。';
  }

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
    spinner: '<svg class="od-spin" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
    spinnerXs: '<svg class="od-spin" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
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

  function captureFromUrlAndHeaders(rawUrl, headerObj) {
    try {
      const u = new URL(rawUrl, location.href);
      if (!u.pathname.includes('/event/nap_cultivate_tool/')) return;
      const uid = u.searchParams.get('uid');
      const region = u.searchParams.get('region');
      if ((uid && captured.uid && uid !== captured.uid) ||
          (region && captured.region && region !== captured.region)) {
        captured.changedAccount = true;
        captured.itemList = captured.basicList = null;
      }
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
                if (url.includes('avatar_basic_list')) captured.basicList = body.data;
                if (url.includes('item_list')) captured.itemList = body.data;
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
    this.__odUrl = typeof url === 'string' ? url : String(url || '');
    this.__odHeaders = {};
    return origOpen.apply(this, arguments);
  };
  PAGE_WIN.XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    if (this.__odHeaders) this.__odHeaders[k] = v;
    return origSetHeader.apply(this, arguments);
  };
  PAGE_WIN.XMLHttpRequest.prototype.send = function () {
    if (this.__odUrl && this.__odUrl.includes('/event/nap_cultivate_tool/')) {
      captureFromUrlAndHeaders(this.__odUrl, this.__odHeaders);
      this.addEventListener('load', () => {
        try {
          const body = JSON.parse(this.responseText);
          if (body && body.retcode === 0 && body.data) {
            if (this.__odUrl.includes('avatar_basic_list')) captured.basicList = body.data;
            if (this.__odUrl.includes('item_list')) captured.itemList = body.data;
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
        if (json.retcode === 10035 || json.retcode === 10041) {
          throw new Error(`触发风控校验（retcode=${json.retcode}）：请在当前官方页面打开任意代理人详情完成加载后重试。`);
        }
        if (json.retcode === -100) {
          throw new Error('登录状态已失效（-100）：请在当前官方页面重新登录。');
        }
        throw new Error(`接口返回异常（retcode=${json.retcode}）：${json.message || '未知错误'}`);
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

  const state = {
    role: null,
    avatars: [],
    weapons: [],
    weaponMap: new Map(),
    hasReadOnce: false,
    filterMode: 'unlocked', // unlocked | S | A | unmaxed | locked
    sortAsc: false,         // false=等级降序, true=等级升序
    running: false,
    abortRequested: false,
    stage1State: 'pending', // pending | active | done | error
    stage1Detail: '等待开始采集',
    stage2State: 'pending', // pending | active | done | stopped | error
    stage2Detail: '读取完成后自动衔接执行',
    progressPct: 0,
    progressText: '',
    probingAvatarId: 0,
    probedIds: new Set(),
    lastJson: '',
    lastMeta: null,         // { kb, avatars, inventory, mapped, partial }
    copiedOnce: false,
  };

  function injectUI() {
    if (document.getElementById('od-zzz-fab')) return;

    const style = document.createElement('style');
    style.textContent = `
      #od-zzz-fab, #od-zzz-fab *,
      #od-zzz-panel, #od-zzz-panel * {
        box-sizing: border-box;
      }

      @keyframes od-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .od-spin { animation: od-spin 0.9s linear infinite; }

      #od-zzz-fab {
        position: fixed;
        right: 16px;
        bottom: 20px;
        z-index: 99999;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: linear-gradient(135deg, #212838 0%, #151a26 100%);
        color: #f4cc58;
        border: 1px solid rgba(244, 204, 88, 0.48);
        border-radius: 999px;
        padding: 10px 16px;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.01em;
        cursor: pointer;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
      }
      #od-zzz-fab:hover {
        background: linear-gradient(135deg, #293247 0%, #1b2232 100%);
        border-color: rgba(244, 204, 88, 0.78);
        transform: translateY(-1px);
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.56);
      }
      #od-zzz-fab:focus-visible,
      #od-zzz-panel button:focus-visible,
      #od-zzz-panel input:focus-visible {
        outline: 2px solid #f4cc58;
        outline-offset: 2px;
      }

      /* ─── 宽版左右双栏主面板 ─── */
      #od-zzz-panel {
        position: fixed;
        right: 16px;
        bottom: 72px;
        width: min(860px, calc(100vw - 32px));
        height: min(600px, calc(100vh - 96px));
        z-index: 99999;
        background: #10141e;
        color: #eef3fc;
        border: 1px solid #283247;
        border-radius: 16px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.04);
        display: none;
        flex-direction: column;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        font-size: 12px;
        line-height: 1.45;
      }
      #od-zzz-panel.open { display: flex; }

      /* ─── 顶栏 ─── */
      .od-header {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 11px 16px;
        background: #141926;
        border-bottom: 1px solid #222c40;
      }
      .od-brand-icon {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        background: rgba(229, 185, 61, 0.14);
        border: 1px solid rgba(229, 185, 61, 0.36);
        color: #f4cc58;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .od-title-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
        flex: 1;
        flex-wrap: wrap;
      }
      .od-title {
        font-size: 14.5px;
        font-weight: 700;
        color: #f6f8fd;
        letter-spacing: 0.01em;
        white-space: nowrap;
      }
      .od-role-pill {
        font-size: 11px;
        font-weight: 500;
        color: #a9b7d2;
        background: #1a2234;
        border: 1px solid #2b364d;
        padding: 2px 9px;
        border-radius: 999px;
        white-space: nowrap;
        max-width: 260px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .od-role-pill.is-ready {
        color: #dce7fc;
        border-color: #3a4c6e;
        background: #1e283e;
      }

      /* ─── 左右双栏工作区 ─── */
      .od-workspace {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        overflow: hidden;
      }

      /* ─── 左栏：276px 固定控制区 ─── */
      .od-sidebar {
        width: 276px;
        flex-shrink: 0;
        background: #131825;
        border-right: 1px solid #212b3f;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow-y: auto;
      }
      .od-sidebar::-webkit-scrollbar { width: 5px; }
      .od-sidebar::-webkit-scrollbar-track { background: transparent; }
      .od-sidebar::-webkit-scrollbar-thumb { background: #29344b; border-radius: 999px; }

      /* 2x2 紧凑数据摘要卡 */
      .od-summary-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
        flex-shrink: 0;
      }
      .od-stat-cell {
        background: #0f1420;
        border: 1px solid #232d42;
        border-radius: 9px;
        padding: 7px 9px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .od-stat-label {
        font-size: 10.5px;
        color: #8f9fba;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .od-stat-value {
        font-size: 15px;
        font-weight: 700;
        color: #f3f7ff;
        line-height: 1.25;
        font-variant-numeric: tabular-nums;
        display: flex;
        align-items: baseline;
        gap: 3px;
        white-space: nowrap;
      }
      .od-stat-unit {
        font-size: 10.5px;
        font-weight: 500;
        color: #8f9fba;
      }
      .od-stat-sub {
        font-size: 10px;
        color: #7c8da8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .od-stat-s { color: #ffd666; }
      .od-stat-a { color: #d3a6ff; }
      .od-stat-sep { color: #566480; font-size: 12px; font-weight: 500; }
      .od-stat-amber { color: #ffc56b; }
      .od-stat-cyan { color: #72dbff; }
      .od-stat-muted { color: #647491; }

      /* 垂直两阶段进度追踪器 */
      .od-pipeline-card {
        flex-shrink: 0;
        background: #0f1420;
        border: 1px solid #232d42;
        border-radius: 10px;
        padding: 10px 11px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .od-pipeline-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 11px;
        font-weight: 700;
        color: #b7c5de;
        letter-spacing: 0.02em;
      }
      .od-pipeline-pct {
        font-size: 11px;
        font-weight: 700;
        color: #f4cc58;
        font-variant-numeric: tabular-nums;
      }
      .od-stage-list {
        display: flex;
        flex-direction: column;
        gap: 0;
      }
      .od-stage-item {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        position: relative;
        padding-bottom: 9px;
      }
      .od-stage-item:last-child {
        padding-bottom: 0;
      }
      .od-stage-rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        flex-shrink: 0;
        align-self: stretch;
      }
      .od-stage-dot {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #1a2234;
        border: 1px solid #33405c;
        color: #8c9cb8;
        font-size: 10.5px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .od-stage-line {
        width: 1.5px;
        flex: 1 1 auto;
        min-height: 10px;
        margin-top: 3px;
        background: #253047;
      }
      .od-stage-item.is-done .od-stage-line {
        background: rgba(56, 178, 122, 0.55);
      }
      .od-stage-item.is-active .od-stage-dot {
        background: rgba(229, 185, 61, 0.16);
        border-color: #e5b93d;
        color: #f4cc58;
      }
      .od-stage-item.is-done .od-stage-dot {
        background: rgba(52, 183, 122, 0.18);
        border-color: rgba(52, 183, 122, 0.65);
        color: #77e6b2;
      }
      .od-stage-item.is-stopped .od-stage-dot {
        background: rgba(235, 165, 65, 0.16);
        border-color: rgba(235, 165, 65, 0.58);
        color: #ffc870;
      }
      .od-stage-item.is-error .od-stage-dot {
        background: rgba(224, 82, 99, 0.18);
        border-color: rgba(224, 82, 99, 0.65);
        color: #ff94a0;
      }
      .od-stage-body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding-top: 1px;
      }
      .od-stage-name {
        font-size: 11.5px;
        font-weight: 700;
        color: #dce5f7;
        line-height: 1.3;
      }
      .od-stage-item.is-pending .od-stage-name {
        color: #9baac4;
        font-weight: 600;
      }
      .od-stage-detail {
        font-size: 10.5px;
        color: #8b9bb6;
        line-height: 1.35;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .od-stage-item.is-active .od-stage-detail {
        color: #f4d67c;
      }
      .od-stage-item.is-done .od-stage-detail {
        color: #82e3b4;
      }

      .od-progress-wrap {
        height: 5px;
        background: #1b2335;
        border-radius: 999px;
        overflow: hidden;
        display: none;
      }
      .od-progress-wrap.show {
        display: block;
      }
      .od-progress-bar {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #e5b93d 0%, #6ee0a6 100%);
        border-radius: 999px;
        transition: width 0.2s ease;
      }

      /* ─── 顺序接力主操作按钮区（按钮 1 与按钮 2 同等重要等级） ─── */
      .od-action-stack {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .od-relay-btn {
        width: 100%;
        min-height: 44px;
        padding: 8px 12px;
        border-radius: 10px;
        border: 1px solid #354361;
        background-color: #1c2437;
        color: #e6eefc;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 9px;
        text-align: left;
        transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
      }
      .od-relay-btn:hover:not(:disabled) {
        background-color: #253049;
        border-color: #4d6087;
      }
      .od-relay-btn:disabled {
        opacity: 0.44;
        cursor: not-allowed;
        background-color: #161c2b;
        border-color: #273147;
        color: #8e9db8;
      }
      .od-relay-num {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        background-color: #26314a;
        border: 1px solid #3e4e70;
        color: #c7d4eb;
        font-size: 12px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .od-relay-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .od-relay-main {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.2;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .od-relay-sub {
        font-size: 10.5px;
        font-weight: 500;
        line-height: 1.25;
        opacity: 0.82;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .od-relay-icon {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        opacity: 0.9;
      }

      /* 激活态主焦点（金色高对比主按钮） */
      .od-relay-btn.is-primary {
        background-color: #e5b93d;
        border-color: #f5d36d;
        color: #111520;
        box-shadow: 0 4px 14px rgba(229, 185, 61, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.3);
      }
      .od-relay-btn.is-primary:hover:not(:disabled) {
        background-color: #f0c74f;
        border-color: #fbe192;
      }
      .od-relay-btn.is-primary .od-relay-num {
        background-color: rgba(17, 21, 32, 0.16);
        border-color: rgba(17, 21, 32, 0.28);
        color: #111520;
      }
      .od-relay-btn.is-primary .od-relay-sub {
        color: #2c2410;
        opacity: 0.92;
      }

      /* 完成退位次级态（按钮 1 完成后让出视觉焦点给按钮 2） */
      .od-relay-btn.is-done {
        background-color: #192233;
        border-color: #2e453e;
        color: #d7e3f7;
      }
      .od-relay-btn.is-done:hover:not(:disabled) {
        background-color: #212d42;
        border-color: #416358;
      }
      .od-relay-btn.is-done .od-relay-num {
        background-color: rgba(52, 183, 122, 0.18);
        border-color: rgba(52, 183, 122, 0.56);
        color: #77e6b2;
      }
      .od-relay-btn.is-done .od-relay-sub {
        color: #8ea3c2;
      }

      /* 已复制确认态（按钮 2 复制后的清晰反馈，仍保持高可见且可重复点击） */
      .od-relay-btn.is-copied {
        background-color: #143628;
        border-color: #2f7d5b;
        color: #b7f5d6;
        box-shadow: 0 3px 12px rgba(47, 125, 91, 0.22);
      }
      .od-relay-btn.is-copied:hover:not(:disabled) {
        background-color: #1a4533;
        border-color: #3d9e74;
      }
      .od-relay-btn.is-copied .od-relay-num {
        background-color: rgba(111, 227, 168, 0.2);
        border-color: rgba(111, 227, 168, 0.55);
        color: #7be8b3;
      }
      .od-relay-btn.is-copied .od-relay-sub {
        color: #8cdbb4;
      }

      /* 采集中危险停止态（与按钮 1 同尺寸替换） */
      .od-relay-btn.is-danger {
        background-color: #562129;
        border-color: #9c3b49;
        color: #ffd0d6;
      }
      .od-relay-btn.is-danger:hover:not(:disabled) {
        background-color: #6b2933;
        border-color: #bd495a;
      }
      .od-relay-btn.is-danger .od-relay-num {
        background-color: rgba(255, 197, 204, 0.14);
        border-color: rgba(255, 197, 204, 0.36);
        color: #ffd0d6;
      }

      /* 辅助操作按钮 */
      .od-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background-color: #1c2437;
        color: #dce6f8;
        border: 1px solid #323f5c;
        border-radius: 8px;
        padding: 6px 11px;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1.2;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 0.13s ease, border-color 0.13s ease, color 0.13s ease;
      }
      .od-btn:hover:not(:disabled) {
        background-color: #26314a;
        border-color: #4b5e85;
      }
      .od-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .od-btn-ghost {
        background-color: transparent;
        border-color: #2b364d;
        color: #a8b6d0;
      }
      .od-btn-ghost:hover:not(:disabled) {
        background-color: #1c2436;
        color: #eef3fc;
        border-color: #415175;
      }
      .od-btn-aux-full {
        width: 100%;
        height: 32px;
        background-color: #161d2c;
        border-color: #2a354d;
        color: #b7c5df;
      }
      .od-btn-aux-full:hover:not(:disabled) {
        background-color: #1e273c;
        border-color: #405175;
        color: #eef3fc;
      }

      /* 左栏底部紧凑语义状态提示区 */
      #od-zzz-status {
        margin-top: auto;
        flex-shrink: 0;
        display: flex;
        align-items: flex-start;
        gap: 7px;
        padding: 8px 10px;
        border-radius: 9px;
        border: 1px solid #263148;
        background: #101521;
        color: #b8c6df;
        font-size: 11px;
        line-height: 1.48;
      }
      #od-zzz-status .od-status-icon {
        flex-shrink: 0;
        margin-top: 1px;
        display: inline-flex;
        color: #889bc0;
      }
      #od-zzz-status .od-status-text {
        flex: 1;
        min-width: 0;
        word-break: break-word;
      }
      #od-zzz-status.is-working {
        background: #152136;
        border-color: #324c78;
        color: #dbe8ff;
      }
      #od-zzz-status.is-working .od-status-icon { color: #7db4ff; }
      #od-zzz-status.is-success {
        background: #10261d;
        border-color: #245e45;
        color: #a8edc9;
      }
      #od-zzz-status.is-success .od-status-icon { color: #6fe3a8; }
      #od-zzz-status.is-warn {
        background: #2c2111;
        border-color: #6b4e21;
        color: #ffd38a;
      }
      #od-zzz-status.is-warn .od-status-icon { color: #f4b855; }
      #od-zzz-status.is-error {
        background: #2c151b;
        border-color: #6f2d38;
        color: #ffc2ca;
      }
      #od-zzz-status.is-error .od-status-icon { color: #ff8a97; }

      /* ─── 右栏：全高独立滚动预览区 ─── */
      .od-main {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        background: #0e121c;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        overflow: hidden;
      }
      .od-preview-head {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .od-preview-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .od-preview-icon {
        color: #8ca0c4;
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
      }
      .od-preview-title {
        font-size: 12.5px;
        font-weight: 700;
        color: #dce5f7;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .od-readonly-tag {
        font-size: 10.5px;
        font-weight: 600;
        color: #8f9fba;
        background: #171e2f;
        border: 1px solid #28344c;
        border-radius: 999px;
        padding: 2px 9px;
        white-space: nowrap;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .od-readonly-tag.is-probing {
        color: #f8d468;
        background: rgba(229, 185, 61, 0.14);
        border-color: rgba(229, 185, 61, 0.45);
      }
      .od-readonly-tag.is-complete {
        color: #7be8b3;
        background: rgba(52, 183, 122, 0.14);
        border-color: rgba(52, 183, 122, 0.45);
      }

      .od-preview-toolbar {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .od-pill-group {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
      }
      .od-pill {
        background: #161d2d;
        color: #9baac5;
        border: 1px solid #283349;
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
        transition: background-color 0.13s ease, color 0.13s ease, border-color 0.13s ease;
      }
      .od-pill:hover {
        color: #eef3fc;
        border-color: #425375;
        background: #1e273c;
      }
      .od-pill.active {
        background: rgba(229, 185, 61, 0.16);
        color: #f8d468;
        border-color: rgba(229, 185, 61, 0.56);
        font-weight: 700;
      }

      .od-search-row {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .od-search-box {
        position: relative;
        flex: 1;
        min-width: 160px;
        display: flex;
        align-items: center;
      }
      .od-search-icon {
        position: absolute;
        left: 9px;
        color: #7c8ca8;
        pointer-events: none;
        display: inline-flex;
      }
      .od-input {
        width: 100%;
        background: #0a0e16;
        color: #eef3fc;
        border: 1px solid #273248;
        border-radius: 8px;
        padding: 6px 28px 6px 30px;
        font-size: 12px;
        outline: none;
        transition: border-color 0.14s ease;
      }
      .od-input::placeholder { color: #71819e; }
      .od-input:focus { border-color: #dca928; }
      .od-search-clear {
        position: absolute;
        right: 6px;
        width: 20px;
        height: 20px;
        border: none;
        border-radius: 50%;
        background: transparent;
        color: #8c9cb8;
        cursor: pointer;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 0;
      }
      .od-search-clear.show { display: inline-flex; }
      .od-search-clear:hover {
        background: #232d42;
        color: #eef3fc;
      }

      /* ─── 代理人卡片列表（全高独立滚动） ─── */
      #od-zzz-list {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        border: 1px solid #1f283b;
        border-radius: 10px;
        padding: 7px;
        background: #0b0f18;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      #od-zzz-list::-webkit-scrollbar { width: 6px; }
      #od-zzz-list::-webkit-scrollbar-track { background: transparent; }
      #od-zzz-list::-webkit-scrollbar-thumb { background: #2b364d; border-radius: 999px; }
      #od-zzz-list::-webkit-scrollbar-thumb:hover { background: #3e4e70; }

      .od-empty-state {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        color: #8a9ab6;
        padding: 32px 20px;
        text-align: center;
      }
      .od-empty-icon {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: #141b2a;
        border: 1px solid #253149;
        color: #8ca0c4;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .od-empty-title {
        font-size: 13px;
        font-weight: 700;
        color: #c8d5ec;
      }
      .od-empty-sub {
        font-size: 11.5px;
        color: #8293b0;
        max-width: 340px;
        line-height: 1.55;
      }

      .od-av-card {
        background: #151c2b;
        border: 1px solid #232e44;
        border-left: 3px solid #596987;
        border-radius: 9px;
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        transition: background-color 0.13s ease, border-color 0.13s ease, box-shadow 0.13s ease;
      }
      .od-av-card:hover {
        background: #1a2335;
        border-color: #32415e;
      }
      .od-av-card.is-s { border-left-color: #e5b93d; }
      .od-av-card.is-a { border-left-color: #a875f5; }
      .od-av-card.is-locked { opacity: 0.76; }
      .od-av-card.is-probing {
        background: #1c2438;
        border-color: rgba(229, 185, 61, 0.72);
        box-shadow: 0 0 0 1px rgba(229, 185, 61, 0.24);
      }

      .od-av-row1 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .od-av-ident {
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        flex-wrap: wrap;
      }
      .od-av-name {
        font-weight: 700;
        font-size: 13px;
        color: #f3f7ff;
        white-space: nowrap;
      }
      .od-av-right {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }

      .od-badge {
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
      .od-b-s { background: #3d2f0f; color: #ffd86b; border: 1px solid #8c6a1b; }
      .od-b-a { background: #2c1d42; color: #dab8ff; border: 1px solid #67439c; }
      .od-b-meta {
        background: #1c2436;
        color: #c2cfe6;
        border: 1px solid #2e3b55;
        font-weight: 600;
      }
      .od-el-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .od-b-rank {
        background: #20283b;
        color: #b4c2dc;
        border: 1px solid #303c56;
        font-weight: 600;
      }
      .od-b-rank-max {
        background: #2a2242;
        color: #d7c2ff;
        border: 1px solid #59468f;
      }
      .od-b-lv-max { background: #123326; color: #7be8b3; border: 1px solid #236148; }
      .od-b-lv-cap { background: #3d2810; color: #ffc46b; border: 1px solid #80541e; }
      .od-b-lv-mid { background: #162942; color: #8ec5ff; border: 1px solid #2b4d7a; }
      .od-b-locked { background: #202635; color: #96a4bf; border: 1px solid #323c52; font-weight: 600; }
      .od-b-core-max { background: #123326; color: #7be8b3; border: 1px solid #236148; }
      .od-b-core-mid { background: #362614; color: #f5be78; border: 1px solid #6e4c23; }
      .od-b-probing {
        background: rgba(229, 185, 61, 0.2);
        color: #ffde7a;
        border: 1px solid rgba(229, 185, 61, 0.72);
      }
      .od-b-probed {
        background: rgba(34, 138, 92, 0.2);
        color: #7ee8b6;
        border: 1px solid rgba(56, 178, 122, 0.52);
      }

      .od-av-row2 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px 10px;
        padding-top: 1px;
      }
      .od-skill-chips {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .od-skill-chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 36px;
        gap: 3px;
        padding: 1px 5px;
        border-radius: 4px;
        background: #101624;
        border: 1px solid #263147;
        font-size: 10.5px;
        line-height: 1.45;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .od-skill-k { color: #8798b6; font-weight: 500; }
      .od-skill-v { color: #dce6f8; font-weight: 700; }
      .od-skill-chip.is-high {
        border-color: #2f5448;
        background: #11241e;
      }
      .od-skill-chip.is-high .od-skill-v { color: #8be6bc; }

      .od-wp-line {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        min-width: 0;
        font-size: 11px;
        line-height: 1.4;
      }
      .od-wp-tag {
        display: inline-flex;
        align-items: center;
        padding: 1px 6px;
        border-radius: 4px;
        font-size: 10.5px;
        font-weight: 700;
        white-space: nowrap;
      }
      .od-wp-tag-eq-max { background: #133427; color: #7be8b3; border: 1px solid #24634a; }
      .od-wp-tag-eq-low { background: #3a2811; color: #ffc870; border: 1px solid #7a531f; }
      .od-wp-tag-bag { background: #112e3d; color: #72dbff; border: 1px solid #1f5d7a; }
      .od-wp-tag-miss { background: #212736; color: #9aa8c4; border: 1px solid #343e54; }
      .od-wp-detail {
        color: #c3cfe5;
        font-variant-numeric: tabular-nums;
      }
      .od-wp-extra {
        color: #8d9cb8;
      }

      /* ─── 窄屏自动回退为上下结构 ─── */
      @media (max-width: 720px) {
        #od-zzz-panel {
          right: 12px;
          bottom: 68px;
          width: calc(100vw - 24px);
          height: min(86vh, 760px);
        }
        .od-workspace {
          flex-direction: column;
          overflow-y: auto;
        }
        .od-sidebar {
          width: 100%;
          border-right: none;
          border-bottom: 1px solid #212b3f;
          overflow-y: visible;
        }
        .od-main {
          flex: 1 0 320px;
          min-height: 320px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .od-spin { animation: none; }
        #od-zzz-fab, .od-btn, .od-relay-btn, .od-pill, .od-av-card, .od-progress-bar { transition: none; }
      }
    `;
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.id = 'od-zzz-fab';
    fab.type = 'button';
    fab.innerHTML = `${ICONS.logo}<span>自动配队采集</span>`;
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'od-zzz-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'OneDragon 养成快照采集器');
    panel.innerHTML = `
      <div class="od-header">
        <span class="od-brand-icon">${ICONS.logo}</span>
        <div class="od-title-wrap">
          <span class="od-title">OneDragon 养成快照采集器</span>
          <span class="od-role-pill" id="od-role-pill">未读取账号</span>
        </div>
        <button class="od-btn od-btn-ghost" type="button" id="od-close-btn">${ICONS.close}<span>收起</span></button>
      </div>

      <div class="od-workspace">
        <aside class="od-sidebar" aria-label="采集控制区">
          <div class="od-summary-grid" id="od-summary-grid">
            <div class="od-stat-cell">
              <span class="od-stat-label">已拥有代理人</span>
              <span class="od-stat-value" id="od-stat-owned"><span class="od-stat-muted">--</span></span>
              <span class="od-stat-sub" id="od-stat-total-sub">等待采集</span>
            </div>
            <div class="od-stat-cell">
              <span class="od-stat-label">S / A 级分布</span>
              <span class="od-stat-value" id="od-stat-rarity"><span class="od-stat-muted">--</span></span>
              <span class="od-stat-sub">按已拥有统计</span>
            </div>
            <div class="od-stat-cell">
              <span class="od-stat-label">已持有专属音擎</span>
              <span class="od-stat-value" id="od-stat-sig"><span class="od-stat-muted">--</span></span>
              <span class="od-stat-sub" id="od-stat-sig-sub">含仓库未装备</span>
            </div>
            <div class="od-stat-cell">
              <span class="od-stat-label">未满级代理人</span>
              <span class="od-stat-value" id="od-stat-unmax"><span class="od-stat-muted">--</span></span>
              <span class="od-stat-sub">含核心技与专属音擎</span>
            </div>
          </div>

          <div style="font-size:13px;line-height:1.5;color:#cce1ff;margin:8px 0">
            <span id="od-gear-summary">同步采集已装备驱动盘和主副词条。</span>
          </div>
          <div class="od-pipeline-card" id="od-pipeline-card">
            <div class="od-pipeline-head">
              <span>采集进度</span>
              <span class="od-pipeline-pct" id="od-pipeline-pct">待开始</span>
            </div>
            <div class="od-stage-list">
              <div class="od-stage-item is-pending" id="od-stage-1">
                <div class="od-stage-rail">
                  <span class="od-stage-dot" id="od-stage1-dot">1</span>
                  <span class="od-stage-line"></span>
                </div>
                <div class="od-stage-body">
                  <div class="od-stage-name">读取账号与代理人练度</div>
                  <div class="od-stage-detail" id="od-stage1-detail">等待开始采集</div>
                </div>
              </div>
              <div class="od-stage-item is-pending" id="od-stage-2">
                <div class="od-stage-rail">
                  <span class="od-stage-dot" id="od-stage2-dot">2</span>
                </div>
                <div class="od-stage-body">
                  <div class="od-stage-name">全量采集核心映射与库存</div>
                  <div class="od-stage-detail" id="od-stage2-detail">读取完成后自动衔接执行</div>
                </div>
              </div>
            </div>
            <div class="od-progress-wrap" id="od-progress-wrap">
              <div class="od-progress-bar" id="od-progress-bar"></div>
            </div>
          </div>

          <div class="od-action-stack">
            <button class="od-relay-btn is-primary" type="button" id="od-collect-btn">
              <span class="od-relay-num" id="od-collect-num">1</span>
              <span class="od-relay-text">
                <span class="od-relay-main" id="od-collect-label">采集快照数据</span>
                <span class="od-relay-sub" id="od-collect-sub">自动串联读取练度与全量采集库存</span>
              </span>
              <span class="od-relay-icon" id="od-collect-icon">${ICONS.collect}</span>
            </button>

            <button class="od-relay-btn is-danger" type="button" id="od-stop-btn" style="display:none;">
              <span class="od-relay-num">${ICONS.stop}</span>
              <span class="od-relay-text">
                <span class="od-relay-main">停止采集</span>
                <span class="od-relay-sub" id="od-stop-sub">等待当前请求结束后汇总已采集数据</span>
              </span>
            </button>

            <button class="od-relay-btn" type="button" id="od-copy-btn" disabled>
              <span class="od-relay-num" id="od-copy-num">2</span>
              <span class="od-relay-text">
                <span class="od-relay-main" id="od-copy-label">复制快照 JSON</span>
                <span class="od-relay-sub" id="od-copy-sub">完成步骤 1 采集后启用</span>
              </span>
              <span class="od-relay-icon" id="od-copy-icon">${ICONS.copy}</span>
            </button>

            <button class="od-btn od-btn-aux-full" type="button" id="od-download-btn" disabled>
              ${ICONS.download}<span id="od-download-label">下载 JSON 文件</span>
            </button>
          </div>

          <div id="od-zzz-status" class="is-idle" role="status" aria-live="polite">
            <span class="od-status-icon" id="od-status-icon">${ICONS.info}</span>
            <span class="od-status-text" id="od-status-text">就绪：直接复用当前官方页面登录态，仅本地剪贴板传递数据，无端口监听，不导出 Cookie。</span>
          </div>
        </aside>

        <main class="od-main" aria-label="代理人练度预览区">
          <div class="od-preview-head">
            <div class="od-preview-title-row">
              <span class="od-preview-icon">${ICONS.database}</span>
              <span class="od-preview-title" id="od-preview-title">代理人练度一览 · 等待采集账号数据</span>
            </div>
            <span class="od-readonly-tag" id="od-probe-counter">只读预览</span>
          </div>

          <div class="od-preview-toolbar">
            <div class="od-pill-group" id="od-filter-pills">
              <button class="od-pill active" type="button" data-filter="unlocked">已拥有</button>
              <button class="od-pill" type="button" data-filter="S">S 级</button>
              <button class="od-pill" type="button" data-filter="A">A 级</button>
              <button class="od-pill" type="button" data-filter="unmaxed">未满级</button>
              <button class="od-pill" type="button" data-filter="locked">未拥有</button>
            </div>
            <div class="od-search-row">
              <div class="od-search-box">
                <span class="od-search-icon">${ICONS.search}</span>
                <input class="od-input" id="od-search" type="text" placeholder="搜索代理人、属性、特性或音擎名称" aria-label="搜索代理人、属性、特性或音擎名称" />
                <button class="od-search-clear" type="button" id="od-search-clear" aria-label="清空搜索">${ICONS.clear}</button>
              </div>
              <button class="od-btn" type="button" id="od-sort-btn">${ICONS.sortDesc}<span>等级降序</span></button>
            </div>
          </div>

          <div id="od-zzz-list">
            <div class="od-empty-state">
              <span class="od-empty-icon">${ICONS.database}</span>
              <div class="od-empty-title">尚未采集代理人数据</div>
              <div class="od-empty-sub">点击左侧步骤 1「采集快照数据」，自动读取全部代理人练度、专属音擎与背包库存；完成后点击步骤 2「复制快照 JSON」。</div>
            </div>
          </div>
        </main>
      </div>
    `;
    document.body.appendChild(panel);

    const statusBar = panel.querySelector('#od-zzz-status');
    const statusIconEl = panel.querySelector('#od-status-icon');
    const statusTextEl = panel.querySelector('#od-status-text');
    const listEl = panel.querySelector('#od-zzz-list');
    const searchEl = panel.querySelector('#od-search');
    const searchClearBtn = panel.querySelector('#od-search-clear');
    const rolePill = panel.querySelector('#od-role-pill');
    const previewTitleEl = panel.querySelector('#od-preview-title');
    const probeCounterEl = panel.querySelector('#od-probe-counter');

    const statOwnedEl = panel.querySelector('#od-stat-owned');
    const statTotalSubEl = panel.querySelector('#od-stat-total-sub');
    const statRarityEl = panel.querySelector('#od-stat-rarity');
    const statSigEl = panel.querySelector('#od-stat-sig');
    const statSigSubEl = panel.querySelector('#od-stat-sig-sub');
    const statUnmaxEl = panel.querySelector('#od-stat-unmax');

    const pipelinePctEl = panel.querySelector('#od-pipeline-pct');
    const stage1Item = panel.querySelector('#od-stage-1');
    const stage1Dot = panel.querySelector('#od-stage1-dot');
    const stage1DetailEl = panel.querySelector('#od-stage1-detail');
    const stage2Item = panel.querySelector('#od-stage-2');
    const stage2Dot = panel.querySelector('#od-stage2-dot');
    const stage2DetailEl = panel.querySelector('#od-stage2-detail');
    const progressWrap = panel.querySelector('#od-progress-wrap');
    const progressBar = panel.querySelector('#od-progress-bar');

    const collectBtn = panel.querySelector('#od-collect-btn');
    const collectNumEl = panel.querySelector('#od-collect-num');
    const collectLabelEl = panel.querySelector('#od-collect-label');
    const collectSubEl = panel.querySelector('#od-collect-sub');
    const collectIconEl = panel.querySelector('#od-collect-icon');
    const stopBtn = panel.querySelector('#od-stop-btn');
    const stopSubEl = panel.querySelector('#od-stop-sub');
    const copyBtn = panel.querySelector('#od-copy-btn');
    const copyNumEl = panel.querySelector('#od-copy-num');
    const copyLabelEl = panel.querySelector('#od-copy-label');
    const copySubEl = panel.querySelector('#od-copy-sub');
    const copyIconEl = panel.querySelector('#od-copy-icon');
    const downloadBtn = panel.querySelector('#od-download-btn');
    const downloadLabelEl = panel.querySelector('#od-download-label');
    const sortBtn = panel.querySelector('#od-sort-btn');
    const filterPillsEl = panel.querySelector('#od-filter-pills');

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

    function syncPipelineUI() {
      const applyStage = (el, dotEl, numStr, st) => {
        el.className = `od-stage-item is-${st}`;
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
      } else if (state.lastJson) {
        progressWrap.classList.add('show');
        progressBar.style.width = `${Math.max(0, Math.min(100, state.progressPct))}%`;
        pipelinePctEl.textContent = state.lastMeta && state.lastMeta.partial ? `${state.progressPct}% · 已停止` : '100% · 已完成';
      } else {
        progressWrap.classList.remove('show');
        progressBar.style.width = '0%';
        pipelinePctEl.textContent = state.stage1State === 'error' || state.stage2State === 'error' ? '异常中断' : '待开始';
      }
    }

    function syncProbeHeaderBadge() {
      const unlockedCount = getUnlockedAvatars().length;
      probeCounterEl.classList.remove('is-probing', 'is-complete');
      if (state.running && state.stage2State === 'active' && unlockedCount > 0) {
        probeCounterEl.classList.add('is-probing');
        probeCounterEl.textContent = `采集中 ${state.probedIds.size} / ${unlockedCount}`;
      } else if (!state.running && state.lastJson && unlockedCount > 0) {
        probeCounterEl.classList.add('is-complete');
        probeCounterEl.textContent = `已采 ${state.probedIds.size} / ${unlockedCount}`;
      } else {
        probeCounterEl.textContent = '只读预览';
      }
    }

    function syncRelayButtons() {
      const hasSnapshot = Boolean(state.lastJson);

      if (state.running) {
        collectBtn.style.display = 'none';
        stopBtn.style.display = 'flex';
        stopBtn.disabled = state.abortRequested;
        stopSubEl.textContent = state.abortRequested
          ? '正在等待当前请求结束并汇总结果...'
          : '点击后将结束采集并保留已完成部分';
      } else {
        stopBtn.style.display = 'none';
        collectBtn.style.display = 'flex';
        collectBtn.disabled = false;
        collectBtn.classList.remove('is-primary', 'is-done');
        if (hasSnapshot) {
          collectBtn.classList.add('is-done');
          collectNumEl.innerHTML = ICONS.stepCheck;
          collectLabelEl.textContent = '重新采集数据';
          const cnt = getUnlockedAvatars().length;
          const estSec = cnt > 0 ? Math.max(1, Math.round(cnt * 1.15)) : 0;
          collectSubEl.textContent = estSec > 0 ? `覆盖 ${cnt} 位已拥有代理人 · 约 ${estSec} 秒` : '重新同步账号练度与背包库存';
          collectIconEl.innerHTML = ICONS.refresh;
        } else {
          collectBtn.classList.add('is-primary');
          collectNumEl.textContent = '1';
          collectLabelEl.textContent = '采集快照数据';
          collectSubEl.textContent = '自动串联读取练度与全量采集库存';
          collectIconEl.innerHTML = ICONS.collect;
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
      downloadLabelEl.textContent = (!state.running && hasSnapshot && state.lastMeta)
        ? `下载 JSON 文件 (${state.lastMeta.kb} KB)`
        : '下载 JSON 文件';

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
        statOwnedEl.innerHTML = `${unlocked.length}<span class="od-stat-unit">位</span>`;
        statTotalSubEl.textContent = `图鉴总计 ${state.avatars.length} 位`;
        statRarityEl.innerHTML = `<span class="od-stat-s">S ${sCnt}</span><span class="od-stat-sep">/</span><span class="od-stat-a">A ${aCnt}</span>`;
        statSigEl.innerHTML = `<span class="${bagSigCnt > 0 ? 'od-stat-cyan' : ''}">${ownedSigCnt}</span><span class="od-stat-unit">把</span>`;
        statSigSubEl.textContent = bagSigCnt > 0 ? `含仓库未装备 ${bagSigCnt} 把` : '含仓库未装备记录';
        statUnmaxEl.innerHTML = `<span class="${unmaxCnt > 0 ? 'od-stat-amber' : ''}">${unmaxCnt}</span><span class="od-stat-unit">位</span>`;
        previewTitleEl.textContent = `代理人练度一览 · 共 ${unlocked.length} 位已拥有`;
      } else {
        statOwnedEl.innerHTML = '<span class="od-stat-muted">--</span>';
        statTotalSubEl.textContent = '等待采集';
        statRarityEl.innerHTML = '<span class="od-stat-muted">--</span>';
        statSigEl.innerHTML = '<span class="od-stat-muted">--</span>';
        statSigSubEl.textContent = '含仓库未装备';
        statUnmaxEl.innerHTML = '<span class="od-stat-muted">--</span>';
        previewTitleEl.textContent = '代理人练度一览 · 等待采集账号数据';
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

      filterPillsEl.querySelectorAll('.od-pill').forEach((btn) => {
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
      filtered.sort((a, b) => {
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        if (a.level !== b.level) return state.sortAsc ? (a.level - b.level) : (b.level - a.level);
        if (a.rarity !== b.rarity) return a.rarity === 'S' ? -1 : 1;
        return a.avatar_id - b.avatar_id;
      });
      return filtered;
    }

    function buildProbeBadgeHtml(avatarId) {
      if (state.probingAvatarId === avatarId) {
        return `<span class="od-badge od-b-probing">${ICONS.spinnerXs}<span>采集中</span></span>`;
      }
      if (state.probedIds.has(avatarId)) {
        return `<span class="od-badge od-b-probed">${ICONS.checkXs}<span>已采</span></span>`;
      }
      return '';
    }

    function updateCardProbeStateInPlace(avatarId) {
      const card = listEl.querySelector(`.od-av-card[data-avatar-id="${avatarId}"]`);
      if (!card) return;
      card.classList.toggle('is-probing', state.probingAvatarId === avatarId);
      const slot = card.querySelector('.od-probe-slot');
      if (slot) slot.innerHTML = buildProbeBadgeHtml(avatarId);
    }

    function renderAvatarList() {
      updateSummaryAndCounts();
      syncProbeHeaderBadge();
      const visible = getVisibleAvatars();
      listEl.innerHTML = '';

      if (state.avatars.length === 0) {
        listEl.innerHTML = `
          <div class="od-empty-state">
            <span class="od-empty-icon">${ICONS.database}</span>
            <div class="od-empty-title">尚未采集代理人数据</div>
            <div class="od-empty-sub">点击左侧步骤 1「采集快照数据」，自动读取全部代理人练度、专属音擎与背包库存；完成后点击步骤 2「复制快照 JSON」。</div>
          </div>
        `;
        return;
      }
      if (visible.length === 0) {
        listEl.innerHTML = '<div class="od-empty-state"><div class="od-empty-sub">当前筛选条件下无匹配代理人。</div></div>';
        return;
      }

      const frag = document.createDocumentFragment();
      for (const av of visible) {
        const card = document.createElement('div');
        const rarityCardCls = av.rarity === 'S' ? 'is-s' : (av.rarity === 'A' ? 'is-a' : '');
        const probingCls = state.probingAvatarId === av.avatar_id ? ' is-probing' : '';
        card.className = `od-av-card ${rarityCardCls}${av.unlocked ? '' : ' is-locked'}${probingCls}`.trim();
        card.dataset.avatarId = String(av.avatar_id);

        const rarityCls = av.rarity === 'S' ? 'od-b-s' : 'od-b-a';
        const elMeta = ELEMENT_META[av.element_type] || null;
        const profName = PROFESSION_LABELS[av.profession] || '';
        let metaHtml = '';
        if (elMeta || profName) {
          const dotHtml = elMeta
            ? `<span class="od-el-dot" style="background:${elMeta.color};"></span>`
            : '';
          const parts = [elMeta ? elMeta.name : '', profName].filter(Boolean).join(' · ');
          metaHtml = `<span class="od-badge od-b-meta">${dotHtml}${escapeHtml(parts)}</span>`;
        }

        const rankCls = av.rank >= 6 ? 'od-b-rank-max' : 'od-b-rank';
        const rankHtml = av.unlocked ? `<span class="od-badge ${rankCls}">${av.rank}影</span>` : '';

        const cap = avatarCapFromPromotes(av.promotes);
        let lvHtml = '';
        let coreHtml = '';
        let skillsHtml = '';

        if (av.unlocked) {
          if (av.level >= 60) {
            lvHtml = '<span class="od-badge od-b-lv-max">Lv.60 满级</span>';
          } else if (av.level === cap && cap < 60) {
            lvHtml = `<span class="od-badge od-b-lv-cap">Lv.${av.level}/${cap} 待突破</span>`;
          } else {
            lvHtml = `<span class="od-badge od-b-lv-mid">Lv.${av.level}/${cap}</span>`;
          }

          const coreNum = (av.skills && av.skills[5]) || 1;
          const coreChar = CORE_LABELS[coreNum] || '0';
          coreHtml = `<span class="od-badge ${coreNum >= 7 ? 'od-b-core-max' : 'od-b-core-mid'}">核心 ${coreChar}</span>`;

          const chips = NORMAL_SKILL_ITEMS.map((item) => {
            const baseLv = stripMindscapeBonus((av.skills && av.skills[item.type]) || 1, av.rank);
            const highCls = baseLv >= 11 ? ' is-high' : '';
            return `<span class="od-skill-chip${highCls}" title="${item.name}基础等级 ${baseLv}"><span class="od-skill-k">${item.short}</span><span class="od-skill-v">${baseLv}</span></span>`;
          }).join('');
          skillsHtml = `<div class="od-skill-chips">${chips}</div>`;
        } else {
          lvHtml = `<span class="od-badge od-b-locked">${av.is_teaser ? '版本预告' : '未拥有'}</span>`;
        }

        const sigSt = resolveSignatureStatus(av, state.weaponMap);
        let wpHtml = '';
        if (sigSt.kind === 'equipped_sig') {
          const tagCls = sigSt.maxed ? 'od-wp-tag-eq-max' : 'od-wp-tag-eq-low';
          wpHtml = `
            <div class="od-wp-line">
              <span class="od-wp-tag ${tagCls}">专属音擎·已装</span>
              <span class="od-wp-detail">${escapeHtml(sigSt.sigName)} ${escapeHtml(sigSt.lvText)}</span>
            </div>
          `;
        } else if (sigSt.kind === 'owned_unequipped_sig') {
          const curNote = sigSt.eqDetail
            ? `当前装备 ${escapeHtml(sigSt.eqDetail.summary)}`
            : '当前未装备音擎';
          wpHtml = `
            <div class="od-wp-line">
              <span class="od-wp-tag od-wp-tag-bag">专属音擎·仓库持有</span>
              <span class="od-wp-detail">${escapeHtml(sigSt.sigName)} ${escapeHtml(sigSt.lvText)}</span>
              <span class="od-wp-extra">（${curNote}）</span>
            </div>
          `;
        } else if (av.unlocked) {
          const sigLabel = sigSt.sigName ? `${escapeHtml(sigSt.sigName)}` : '无专属音擎记录';
          const curNote = sigSt.eqDetail
            ? `当前装备 ${escapeHtml(sigSt.eqDetail.summary)}`
            : '当前未装备音擎';
          wpHtml = `
            <div class="od-wp-line">
              <span class="od-wp-tag od-wp-tag-miss">未持有专属音擎</span>
              <span class="od-wp-detail">${sigLabel}</span>
              <span class="od-wp-extra">· ${curNote}</span>
            </div>
          `;
        } else {
          wpHtml = `
            <div class="od-wp-line">
              <span class="od-wp-extra">${av.is_teaser ? '预告代理人，尚未开放当前账号练度记录' : '尚未获取该代理人，全量采集仅覆盖已拥有代理人'}</span>
            </div>
          `;
        }

        const probeBadgeHtml = buildProbeBadgeHtml(av.avatar_id);

        card.innerHTML = `
          <div class="od-av-row1">
            <div class="od-av-ident">
              <span class="od-badge ${rarityCls}">${escapeHtml(av.rarity || '?')}</span>
              <span class="od-av-name">${escapeHtml(av.name)}</span>
              ${metaHtml}
              ${rankHtml}
            </div>
            <div class="od-av-right">
              <span class="od-probe-slot">${probeBadgeHtml}</span>
              ${lvHtml}
              ${coreHtml}
            </div>
          </div>
          <div class="od-av-row2">
            ${skillsHtml}
            ${wpHtml}
          </div>
        `;
        frag.appendChild(card);
      }
      listEl.appendChild(frag);
    }

    // ─── 事件绑定 ──────────────────────────────────────────

    fab.addEventListener('click', () => panel.classList.toggle('open'));
    panel.querySelector('#od-close-btn').addEventListener('click', () => panel.classList.remove('open'));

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

    filterPillsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.od-pill');
      if (!btn || !btn.dataset.filter) return;
      state.filterMode = btn.dataset.filter;
      renderAvatarList();
    });

    sortBtn.addEventListener('click', () => {
      state.sortAsc = !state.sortAsc;
      sortBtn.innerHTML = state.sortAsc
        ? `${ICONS.sortAsc}<span>等级升序</span>`
        : `${ICONS.sortDesc}<span>等级降序</span>`;
      renderAvatarList();
    });

    stopBtn.addEventListener('click', () => {
      if (!state.running) return;
      state.abortRequested = true;
      syncRelayButtons();
      setStatus('正在停止采集，等待当前请求完成后汇总已采集结果...', 'working');
    });

    // ─── 按钮 1：自动串联阶段 1（读取）→ 阶段 2（全量采集） ───

    collectBtn.addEventListener('click', async () => {
      if (state.running) return;
      const useCapturedCache = !state.hasReadOnce;
      state.running = true;
      state.abortRequested = false;
      state.copiedOnce = false;
      state.lastJson = '';
      state.lastMeta = null;
      state.probingAvatarId = 0;
      state.probedIds.clear();
      state.stage1State = 'active';
      state.stage1Detail = '正在识别账号并读取代理人列表...';
      state.stage2State = 'pending';
      state.stage2Detail = '读取完成后自动衔接执行';
      state.progressPct = 4;
      state.progressText = '阶段 1/2';
      syncRelayButtons();

      try {
        // ── 阶段 1：读取账号、代理人练度与音擎仓库 ──
        setStatus('阶段 1：正在识别绝区零账号并读取全量代理人列表...', 'working');
        const role = await resolveRole();
        function checkRole() {
          if (captured.changedAccount || (captured.uid && String(role.uid) !== String(captured.uid)) ||
              (captured.region && role.region !== captured.region)) {
            throw Error('养成页账号信息不一致，请刷新并核对当前账号。');
          }
        }
        checkRole();
        const gearLabel = panel.querySelector('#od-gear-summary');
        gearLabel.textContent = '正在采集驱动盘，稍后显示覆盖人数。';
        state.role = role;
        const q = `uid=${encodeURIComponent(role.uid)}&region=${encodeURIComponent(role.region)}`;

        const basicData = (useCapturedCache && captured.basicList) || await apiRequest(
          `https://${API_HOST_LIST}/event/nap_cultivate_tool/user/avatar_basic_list?${q}`
        );
        const basicEntries = (basicData && basicData.list) || [];
        const unlockedIds = basicEntries
          .filter((e) => e.unlocked && e.avatar && e.avatar.id)
          .map((e) => Number(e.avatar.id));

        const detailMap = new Map();
        for (let i = 0; i < unlockedIds.length; i += 10) {
          if (state.abortRequested) break;
          const chunk = unlockedIds.slice(i, i + 10);
          const doneNum = Math.min(i + chunk.length, unlockedIds.length);
          state.stage1Detail = `正在读取代理人详细练度 (${doneNum}/${unlockedIds.length})`;
          state.progressPct = 6 + Math.round((doneNum / Math.max(1, unlockedIds.length)) * 8);
          state.progressText = `阶段 1 · ${doneNum}/${unlockedIds.length}`;
          syncPipelineUI();
          setStatus(`阶段 1：正在读取已拥有代理人详细练度 (${doneNum} / ${unlockedIds.length})...`, 'working');

          const detData = await apiRequest(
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
          for (const item of (detData && detData.list) || []) {
            if (item && item.avatar && item.avatar.id) {
              detailMap.set(Number(item.avatar.id), item);
            }
          }
          if (i + 10 < unlockedIds.length && !state.abortRequested) await sleep(350);
        }

        if (state.abortRequested) {
          state.stage1State = 'stopped';
          state.stage1Detail = '已在读取阶段停止';
          state.stage2State = 'pending';
          state.stage2Detail = '未开始采集';
          setStatus('已停止采集，未生成快照。', 'warn');
          return;
        }

        state.stage1Detail = '正在读取音擎目录与仓库记录...';
        state.progressPct = 15;
        syncPipelineUI();
        setStatus('阶段 1：正在读取音擎目录与仓库持有记录...', 'working');

        const itemData = (useCapturedCache && captured.itemList) || await apiRequest(
          `https://${API_HOST_LIST}/event/nap_cultivate_tool/user/item_list?avatar_id=1011&${q}`
        );

        const avatars = [];
        for (const entry of basicEntries) {
          const baseAv = entry.avatar || {};
          const aid = Number(baseAv.id || 0);
          if (!aid) continue;
          const det = detailMap.get(aid);
          const av = (det && det.avatar) || baseAv;
          const skills = {};
          for (const sk of av.skills || []) {
            if (sk.skill_type !== undefined && sk.level !== undefined) {
              skills[Number(sk.skill_type)] = Number(sk.level);
            }
          }
          const wp = det && det.weapon;
          avatars.push({
            avatar_id: aid,
            name: String(av.name_mi18n || baseAv.name_mi18n || `#${aid}`),
            full_name: String(av.full_name_mi18n || baseAv.full_name_mi18n || ''),
            rarity: String(av.rarity || baseAv.rarity || ''),
            element_type: Number(av.element_type || baseAv.element_type || 0),
            profession: Number(av.avatar_profession || baseAv.avatar_profession || 0),
            unlocked: Boolean(entry.unlocked),
            is_teaser: Boolean(entry.is_teaser),
            level: Number(av.level || 0),
            promotes: Number(av.promotes || 1),
            rank: Number(av.rank || 0),
            skills,
            signature_weapon_id: Number(av.signature_weapon_id || baseAv.signature_weapon_id || 0),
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

        const targets = getUnlockedAvatars();
        const roleName = role.nickname || `UID ${role.uid.slice(-4)}`;
        rolePill.textContent = role.level ? `${roleName} · Lv.${role.level}` : roleName;
        rolePill.classList.add('is-ready');

        state.stage1State = 'done';
        state.stage1Detail = `已读取 ${targets.length} 位代理人 · ${state.weapons.length} 条音擎`;
        renderAvatarList();

        if (targets.length === 0) {
          state.stage2State = 'error';
          state.stage2Detail = '当前账号无可采集的已拥有代理人';
          setStatus('读取完成，但当前账号暂无已拥有代理人可供采集。', 'error');
          return;
        }

        // ── 阶段 2：全量采集核心材料映射与真实背包库存 ──
        state.stage2State = 'active';
        const inventory = {};
        const itemNames = {};
        const inventoryByName = {};
        const avatarMaterials = {};
        const completedTargets = [];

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

        for (let i = 0; i < targets.length; i++) {
          if (state.abortRequested) break;
          const av = targets[i];
          const prevProbing = state.probingAvatarId;
          state.probingAvatarId = av.avatar_id;
          if (prevProbing) updateCardProbeStateInPlace(prevProbing);
          updateCardProbeStateInPlace(av.avatar_id);

          const pct = Math.min(99, 15 + Math.round(((i + 0.5) / targets.length) * 84));
          state.progressPct = pct;
          state.progressText = `${pct}%`;
          state.stage2Detail = `正在采集 ${i + 1} / ${targets.length} · ${av.name}`;
          syncPipelineUI();
          syncProbeHeaderBadge();
          setStatus(`阶段 2：正在采集 ${i + 1} / ${targets.length} · ${av.name}（${av.rarity} 级 · Lv.${av.level}）的核心材料映射与背包库存...`, 'working');

          // 探针音擎优先选用专属音擎，确保三阶音擎组件库存与代理人特性对齐
          const wpId = av.signature_weapon_id
            || (av.equipped_weapon && av.equipped_weapon.weapon_id)
            || (state.weapons.find((w) => w.profession === av.profession) || {}).weapon_id
            || 0;

          const payload = {
            avatar_id: av.avatar_id,
            avatar_current_level: 1,
            avatar_current_promotes: 1,
            avatar_level: 60,
            skills: [0, 1, 2, 3, 6].map((st) => ({ skill_type: st, init_level: 1, level: 12 }))
              .concat([{ skill_type: 5, init_level: 1, level: 7 }]),
          };
          if (wpId) {
            payload.weapon_info = {
              weapon_id: wpId,
              weapon_init_level: 0,
              weapon_promotes: 0,
              weapon_level: 60,
            };
          }

          const calcData = await apiRequest(
            `https://${API_HOST_CALC}/event/nap_cultivate_tool/user/avatar_calc?${q}`,
            'POST',
            payload,
            true
          );

          const owns = (calcData && calcData.user_owns_materials) || {};
          for (const [k, v] of Object.entries(owns)) {
            inventory[String(k)] = Number(v || 0);
          }
          for (const listKey of ['avatar_consume', 'skill_consume', 'weapon_consume', 'need_get']) {
            for (const m of (calcData && calcData[listKey]) || []) {
              if (m && m.id && m.name) {
                const sid = String(m.id);
                const cleanName = String(m.name).trim().replace(/:/g, '：');
                itemNames[sid] = cleanName;
                if (sid in inventory) {
                  inventoryByName[cleanName] = inventory[sid];
                }
              }
            }
          }
          for (const [sid, bname] of Object.entries(builtinNames)) {
            if (!itemNames[sid]) itemNames[sid] = bname;
            if (sid in inventory) inventoryByName[bname] = inventory[sid];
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
              if (effectiveOwned > (inventory[expId] || 0)) {
                inventory[expId] = effectiveOwned;
                inventoryByName[expName] = effectiveOwned;
              }
            }
          }

          avatarMaterials[String(av.avatar_id)] = classifyCoreMaterials(calcData && calcData.skill_consume);
          completedTargets.push(av);
          state.probedIds.add(av.avatar_id);
          state.probingAvatarId = 0;
          updateCardProbeStateInPlace(av.avatar_id);

          const donePct = Math.min(100, 15 + Math.round(((i + 1) / targets.length) * 85));
          state.progressPct = donePct;
          state.progressText = `${donePct}%`;
          syncPipelineUI();
          syncProbeHeaderBadge();

          if (i + 1 < targets.length && !state.abortRequested) {
            await sleep(850 + Math.floor(Math.random() * 350));
          }
        }

        if (state.probingAvatarId) {
          const prev = state.probingAvatarId;
          state.probingAvatarId = 0;
          updateCardProbeStateInPlace(prev);
        }

        if (completedTargets.length === 0) {
          state.stage2State = 'stopped';
          state.stage2Detail = '已停止采集，未生成快照';
          setStatus('已停止采集，未生成快照。', 'warn');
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
          selected_avatar_ids: completedTargets.map((a) => a.avatar_id),
          avatars: state.avatars,
          weapons: state.weapons,
          inventory,
          inventory_by_name: inventoryByName,
          item_names: itemNames,
          avatar_materials: avatarMaterials,
        };

        checkRole();
        gearLabel.textContent = attachDiscs(snapshot, detailMap);
        const jsonText = JSON.stringify(snapshot);
        const kb = (jsonText.length / 1024).toFixed(1);
        const partial = Boolean(state.abortRequested && completedTargets.length < targets.length);
        state.lastJson = jsonText;
        state.lastMeta = {
          kb,
          avatars: state.avatars.length,
          inventory: Object.keys(inventory).length,
          mapped: completedTargets.length,
          partial,
        };
        // 快照只保留在脚本内部，复制或下载由用户操作。

        if (partial) {
          state.stage2State = 'stopped';
          state.stage2Detail = `已停止 · 汇总 ${completedTargets.length}/${targets.length} 位映射`;
          state.progressPct = Math.round((completedTargets.length / targets.length) * 100);
          setStatus(
            `已停止并汇总当前结果（${kb} KB，已采 ${completedTargets.length} / ${targets.length} 位映射、${Object.keys(inventory).length} 项库存）。请点击步骤 2「复制快照 JSON」。`,
            'warn'
          );
        } else {
          state.stage2State = 'done';
          state.stage2Detail = `已完成 · ${completedTargets.length} 位映射 / ${Object.keys(inventory).length} 项库存`;
          state.progressPct = 100;
          setStatus(
            `采集完成（${kb} KB）：含 ${state.avatars.length} 位代理人、${Object.keys(inventory).length} 项库存与 ${completedTargets.length} 位核心材料映射。请点击步骤 2「复制快照 JSON」。`,
            'success'
          );
        }
      } catch (err) {
        if (state.stage1State === 'active') {
          state.stage1State = 'error';
          state.stage1Detail = '读取失败';
        } else {
          state.stage2State = 'error';
          state.stage2Detail = '采集异常中断';
        }
        if (state.probingAvatarId) {
          const prev = state.probingAvatarId;
          state.probingAvatarId = 0;
          updateCardProbeStateInPlace(prev);
        }
        setStatus(`采集失败：${err.message || err}`, 'error');
      } finally {
        state.running = false;
        state.abortRequested = false;
        syncRelayButtons();
      }
    });

    // ─── 按钮 2：复制快照 JSON（独立有效用户手势，支持重复复制） ───

    copyBtn.addEventListener('click', async () => {
      if (state.running || !state.lastJson) return;
      const ok = await copyToClipboard(state.lastJson);
      if (ok) {
        state.copiedOnce = true;
        syncRelayButtons();
        const kb = state.lastMeta ? `${state.lastMeta.kb} KB` : '';
        setStatus(
          `已复制至剪贴板（${kb}）。请切换至 OneDragon「养成材料规划」，点击「从剪贴板导入」以核算缺口并写入计划。`,
          'success'
        );
      } else {
        setStatus('浏览器限制剪贴板写入，请点击「下载 JSON 文件」导出快照。', 'error');
      }
    });

    downloadBtn.addEventListener('click', () => {
      if (state.running || !state.lastJson) return;
      const ts = formatLocalIsoTimestamp(new Date()).slice(0, 19).replace(/:/g, '-');
      const filename = `zzz-cultivate-snapshot-${ts}.json`;
      downloadJsonFile(state.lastJson, filename);
      setStatus(`已下载快照文件 ${filename}，可在 OneDragon「养成材料规划」中选择文件导入。`, 'success');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectUI, { once: true });
  } else {
    injectUI();
  }
})();