/* game-core.js — 纯逻辑层：内容数据、需求校验、结算规则。不依赖 DOM，可在 Node 中单测。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GameCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------- 类型化错误 ---------- */
  class GameError extends Error {
    constructor(code, message) {
      super(message);
      this.name = 'GameError';
      this.code = code;
    }
  }

  /* ---------- 卡通 SVG 家具素材（无外部图片依赖） ---------- */
  var S = function (body) {
    return '<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" ' +
      'stroke="#4a4640" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">' + body + '</svg>';
  };

  var ICONS = {
    sofa: S('<rect x="8" y="26" width="48" height="22" rx="6" fill="#f49a7b"/>' +
      '<rect x="12" y="18" width="40" height="16" rx="6" fill="#ffb694"/>' +
      '<rect x="6" y="28" width="10" height="20" rx="4" fill="#e9815f"/>' +
      '<rect x="48" y="28" width="10" height="20" rx="4" fill="#e9815f"/>' +
      '<path d="M14 48v5M50 48v5" />'),
    bed: S('<rect x="6" y="30" width="52" height="18" rx="5" fill="#8fc4e8"/>' +
      '<rect x="6" y="20" width="12" height="24" rx="4" fill="#c9a37a"/>' +
      '<rect x="18" y="24" width="20" height="9" rx="4" fill="#fff7e8"/>' +
      '<path d="M38 30h20v11H38" fill="#6fa9d6"/><path d="M12 48v5M52 48v5"/>'),
    desk: S('<rect x="6" y="24" width="52" height="9" rx="3" fill="#d9a875"/>' +
      '<path d="M11 33v18M53 33v18"/>' +
      '<rect x="36" y="33" width="16" height="12" rx="2" fill="#c08f5f"/>' +
      '<path d="M44 39h2"/><rect x="14" y="14" width="14" height="10" rx="2" fill="#f7f2e6"/>' +
      '<path d="M18 18h6"/>'),
    chair: S('<rect x="18" y="32" width="28" height="8" rx="3" fill="#e5b06e"/>' +
      '<rect x="18" y="12" width="28" height="20" rx="5" fill="#f0c184"/>' +
      '<path d="M22 40v12M42 40v12"/><path d="M22 20h20"/>'),
    bookshelf: S('<rect x="12" y="8" width="40" height="48" rx="3" fill="#c9925f"/>' +
      '<rect x="16" y="12" width="32" height="13" fill="#f6e6cc"/>' +
      '<rect x="16" y="28" width="32" height="13" fill="#f6e6cc"/>' +
      '<rect x="16" y="44" width="32" height="8" fill="#f6e6cc"/>' +
      '<path d="M20 12v13M26 12v13M32 12v13" stroke="#e9785f"/>' +
      '<path d="M20 28v13M28 28v13M36 28v13" stroke="#67a5a0"/>' +
      '<path d="M22 44v8M34 44v8" stroke="#d8a45b"/>'),
    plant: S('<path d="M24 42h16l-2 14H26z" fill="#e08c63"/>' +
      '<path d="M32 42V20" stroke="#5b9c6f"/>' +
      '<path d="M32 30c-10 0-14-6-14-12 8 0 14 4 14 12z" fill="#79c58b"/>' +
      '<path d="M32 26c10 0 14-6 14-12-8 0-14 4-14 12z" fill="#67b57c"/>' +
      '<path d="M32 20c-6-2-6-8 0-12 6 4 6 10 0 12z" fill="#8ed69a"/>'),
    lamp: S('<path d="M32 52V22"/><path d="M22 52h20"/>' +
      '<path d="M22 22h20l-4-13H26z" fill="#ffd777"/>' +
      '<path d="M26 22h12" stroke="#e8b950"/>'),
    rug: S('<ellipse cx="32" cy="36" rx="26" ry="14" fill="#f3c9a0"/>' +
      '<ellipse cx="32" cy="36" rx="19" ry="9" fill="none" stroke="#e3917c"/>' +
      '<ellipse cx="32" cy="36" rx="8" ry="4" fill="#e3917c"/>'),
    tv: S('<rect x="8" y="12" width="48" height="32" rx="4" fill="#4f5a68"/>' +
      '<rect x="12" y="16" width="40" height="24" rx="2" fill="#9fd9e8"/>' +
      '<path d="M32 44v8M22 52h20"/>'),
    art: S('<rect x="10" y="8" width="44" height="44" rx="3" fill="#f7e9c9"/>' +
      '<rect x="14" y="12" width="36" height="36" fill="#cfe8e3"/>' +
      '<circle cx="24" cy="22" r="5" fill="#ffd06f"/>' +
      '<path d="M14 42l12-14 8 9 6-6 10 11z" fill="#79b58d"/>'),
    table: S('<rect x="8" y="28" width="48" height="8" rx="3" fill="#d9a875"/>' +
      '<path d="M13 36v16M51 36v16"/>' +
      '<rect x="26" y="18" width="9" height="10" rx="2" fill="#f7f2e6"/>' +
      '<path d="M39 28v-8h6v8" fill="#e9785f" stroke="#b95f4a"/>'),
    cabinet: S('<rect x="10" y="20" width="44" height="30" rx="3" fill="#c9925f"/>' +
      '<path d="M32 20v30"/><circle cx="28" cy="35" r="1.8" fill="#4a4640"/>' +
      '<circle cx="36" cy="35" r="1.8" fill="#4a4640"/>' +
      '<path d="M14 50v5M50 50v5"/>'),
    easel: S('<path d="M32 8v10M18 54L28 18M46 54L36 18"/>' +
      '<rect x="20" y="16" width="24" height="26" rx="2" fill="#f7f2e6"/>' +
      '<circle cx="28" cy="25" r="3" fill="#ffd06f"/>' +
      '<path d="M22 38l8-9 5 6 4-4 5 7z" fill="#79b58d"/>')
  };

  /* ---------- 可配置项 ---------- */
  var WALL_COLORS = [
    { id: 'cream', name: '奶油白', hex: '#f7ead2', edge: '#e6d3b1' },
    { id: 'mint', name: '薄荷绿', hex: '#cfe9dd', edge: '#a9d3c1' },
    { id: 'peach', name: '暖橘粉', hex: '#fbd8c4', edge: '#efb79c' },
    { id: 'blue', name: '雾霾蓝', hex: '#c8dcec', edge: '#a4c2da' },
    { id: 'lilac', name: '淡紫', hex: '#e2d7f0', edge: '#c3b2df' },
    { id: 'gray', name: '浅灰', hex: '#e4e5e2', edge: '#c8cac6' }
  ];

  var FLOORS = [
    { id: 'light-wood', name: '浅木地板', hex: '#e8c89b', line: '#d3aa76', kind: 'wood' },
    { id: 'dark-wood', name: '深木地板', hex: '#b8895f', line: '#9a6f4b', kind: 'wood' },
    { id: 'white-tile', name: '白瓷砖', hex: '#f2f1ea', line: '#d9d8cf', kind: 'tile' },
    { id: 'gray-tile', name: '灰瓷砖', hex: '#cfd2d0', line: '#b3b8b5', kind: 'tile' }
  ];

  var FURNITURE = [
    { id: 'sofa', name: '布艺沙发', tags: ['sofa', 'soft', 'cozy', 'fabric'], icon: ICONS.sofa },
    { id: 'bed', name: '双人床', tags: ['bed', 'soft', 'cozy', 'fabric'], icon: ICONS.bed },
    { id: 'desk', name: '书桌', tags: ['desk', 'wood', 'work'], icon: ICONS.desk },
    { id: 'chair', name: '木椅', tags: ['chair', 'wood', 'seat'], icon: ICONS.chair },
    { id: 'bookshelf', name: '书架', tags: ['bookshelf', 'wood', 'storage', 'book'], icon: ICONS.bookshelf },
    { id: 'plant', name: '绿植', tags: ['plant', 'green', 'decor'], icon: ICONS.plant },
    { id: 'lamp', name: '落地灯', tags: ['lamp', 'light', 'decor'], icon: ICONS.lamp },
    { id: 'rug', name: '地毯', tags: ['rug', 'soft', 'decor', 'fabric'], icon: ICONS.rug },
    { id: 'tv', name: '电视', tags: ['tv', 'tech', 'entertainment'], icon: ICONS.tv },
    { id: 'art', name: '装饰画', tags: ['art', 'decor'], icon: ICONS.art },
    { id: 'table', name: '茶几', tags: ['table', 'wood'], icon: ICONS.table },
    { id: 'cabinet', name: '边柜', tags: ['cabinet', 'wood', 'storage'], icon: ICONS.cabinet },
    { id: 'easel', name: '画架', tags: ['easel', 'art', 'wood', 'decor'], icon: ICONS.easel }
  ];

  var FURNITURE_BY_ID = FURNITURE.reduce(function (m, f) { m[f.id] = f; return m; }, {});
  var WALL_BY_ID = WALL_COLORS.reduce(function (m, c) { m[c.id] = c; return m; }, {});
  var FLOOR_BY_ID = FLOORS.reduce(function (m, f) { m[f.id] = f; return m; }, {});

  /* 6 个格位：上排靠窗，下排靠门 */
  var ZONES = ['window', 'window', 'window', 'door', 'door', 'door'];
  var ZONE_LABELS = { window: '靠窗', door: '靠门' };

  /* ---------- 关卡内容：公开需求 ---------- */
  var LEVELS = [
    {
      id: 1,
      client: '小林',
      avatar: '🧑‍🎨',
      title: '温馨小公寓',
      intro: '第一次自己住，想要简单又暖和的感觉～',
      approve: '哇，就是这个感觉！谢谢设计师！',
      reject: '嗯…好像和我想的不太一样，再看看需求清单好吗？',
      reward: 1200,
      penalty: 200,
      requirements: [
        { type: 'wall', value: 'cream', label: '墙面刷成「奶油白」' },
        { type: 'has', tag: 'sofa', label: '客厅要有一张沙发' },
        { type: 'has', tag: 'plant', label: '摆一盆绿植' }
      ]
    },
    {
      id: 2,
      client: '陈先生',
      avatar: '👨‍💼',
      title: '安静的书房',
      intro: '我在家办公，需要能静下心工作的一间房。',
      approve: '工作效率肯定翻倍，这间我要了！',
      reject: '书房的核心是能办公呀，再调整一下吧。',
      reward: 1800,
      penalty: 300,
      requirements: [
        { type: 'floor', value: 'light-wood', label: '铺「浅木地板」' },
        { type: 'has', tag: 'desk', label: '要有一张书桌' },
        { type: 'has', tag: 'bookshelf', label: '要有一个书架' },
        { type: 'atLeastTotal', n: 3, label: '家具总数至少 3 件' }
      ]
    },
    {
      id: 3,
      client: '周太太',
      avatar: '👩‍👧',
      title: '亲子客厅',
      intro: '家里有小朋友，东西别太多，软软的最舒服。',
      approve: '孩子一进门就笑了，太满意啦！',
      reject: '还是有点挤/有点硬，麻烦按清单再改改。',
      reward: 2400,
      penalty: 400,
      requirements: [
        { type: 'wall', value: 'mint', label: '墙面刷成「薄荷绿」' },
        { type: 'atLeast', tag: 'soft', n: 2, label: '至少 2 件软质家具（沙发/床/地毯）' },
        { type: 'atMost', n: 4, label: '家具总数不超过 4 件' },
        { type: 'avoid', tag: 'tv', label: '不要放电视' }
      ]
    },
    {
      id: 4,
      client: 'Ada',
      avatar: '👩‍🎨',
      title: '阳光画室',
      intro: '我要一进门就有光、有绿意、有画的地方。',
      approve: '光线和颜色都对，这里能画出好作品！',
      reject: '采光和氛围还差一点，请参考清单重做。',
      reward: 3200,
      penalty: 500,
      requirements: [
        { type: 'floor', value: 'white-tile', label: '铺「白瓷砖」' },
        { type: 'wall', value: 'peach', label: '墙面刷成「暖橘粉」' },
        { type: 'atLeast', tag: 'plant', n: 2, label: '至少 2 盆绿植' },
        { type: 'zone', tag: 'art', zone: 'window', label: '画架或装饰画要放在靠窗一排' },
        { type: 'atLeastTotal', n: 4, label: '家具总数至少 4 件' }
      ]
    },
    {
      id: 5,
      client: '王总',
      avatar: '🧑‍💼',
      title: '梦幻主卧 · 最终关',
      intro: '最后一单，要求比较多，但报酬也很可观。',
      approve: '完美，这就是我要的主卧！合作愉快。',
      reject: '细节还没到位，我给你一次重做的机会。',
      reward: 5000,
      penalty: 800,
      requirements: [
        { type: 'wall', value: 'blue', label: '墙面刷成「雾霾蓝」' },
        { type: 'floor', value: 'dark-wood', label: '铺「深木地板」' },
        { type: 'has', tag: 'bed', label: '要有一张双人床' },
        { type: 'zone', tag: 'bed', zone: 'window', label: '床要放在靠窗一排' },
        { type: 'has', tag: 'lamp', label: '要有一盏落地灯' },
        { type: 'atLeastTotal', n: 5, label: '家具总数至少 5 件' },
        { type: 'atMost', n: 6, label: '家具总数不超过 6 件' }
      ]
    }
  ];

  /* ---------- 纯逻辑 ---------- */
  function freshDesign() {
    return { wall: 'gray', floor: 'gray-tile', cells: [null, null, null, null, null, null] };
  }

  function freshState() {
    return { level: 0, money: 0, redos: 0, design: freshDesign(), finished: false };
  }

  function getLevel(index) {
    var lv = LEVELS[index];
    if (!lv) throw new GameError('LEVEL_NOT_FOUND', '关卡不存在');
    return lv;
  }

  function matches(def, tag) {
    return !!def && (def.id === tag || def.tags.indexOf(tag) !== -1);
  }

  function placedItems(design) {
    return design.cells
      .map(function (id, i) {
        return id ? { def: FURNITURE_BY_ID[id], zone: ZONES[i], index: i } : null;
      })
      .filter(function (it) { return !!it && !!it.def; });
  }

  function checkRequirement(req, design) {
    if (!design || !design.cells || design.cells.length !== ZONES.length) {
      throw new GameError('INVALID_DESIGN', '设计数据不合法');
    }
    var items = placedItems(design);
    switch (req.type) {
      case 'wall': return design.wall === req.value;
      case 'floor': return design.floor === req.value;
      case 'has': return items.some(function (it) { return matches(it.def, req.tag); });
      case 'avoid': return !items.some(function (it) { return matches(it.def, req.tag); });
      case 'atLeast': return items.filter(function (it) { return matches(it.def, req.tag); }).length >= req.n;
      case 'atLeastTotal': return items.length >= req.n;
      case 'atMost': return items.length <= req.n;
      case 'zone': return items.some(function (it) {
        return matches(it.def, req.tag) && it.zone === req.zone;
      });
      default: throw new GameError('UNKNOWN_REQUIREMENT', '未知需求类型: ' + req.type);
    }
  }

  function evaluate(level, design) {
    var results = level.requirements.map(function (req, i) {
      return { index: i, label: req.label, passed: checkRequirement(req, design), req: req };
    });
    var failed = results.filter(function (r) { return !r.passed; });
    return { passed: failed.length === 0, results: results, failed: failed };
  }

  /* 结算为纯函数：返回新状态，不修改入参 */
  function settle(state, passed) {
    var next = {
      level: state.level,
      money: state.money,
      redos: state.redos,
      finished: state.finished,
      design: {
        wall: state.design.wall,
        floor: state.design.floor,
        cells: state.design.cells.slice()
      }
    };
    var level = getLevel(state.level);
    if (passed) {
      next.money += level.reward;
      next.level += 1;
      next.design = freshDesign();
      next.finished = next.level >= LEVELS.length;
      return { state: next, delta: level.reward, level: level };
    }
    var cost = Math.min(next.money, level.penalty);
    next.money -= cost;
    next.redos += 1;
    return { state: next, delta: -cost, level: level };
  }

  function grade(redos) {
    if (redos === 0) return { key: 'S', text: '神级设计师 · 零返工' };
    if (redos <= 2) return { key: 'A', text: '金牌设计师 · 几乎一次过' };
    if (redos <= 5) return { key: 'B', text: '靠谱设计师 · 小有波折' };
    return { key: 'C', text: '成长型设计师 · 越挫越勇' };
  }

  return {
    GameError: GameError,
    WALL_COLORS: WALL_COLORS, FLOORS: FLOORS, FURNITURE: FURNITURE,
    WALL_BY_ID: WALL_BY_ID, FLOOR_BY_ID: FLOOR_BY_ID, FURNITURE_BY_ID: FURNITURE_BY_ID,
    ZONES: ZONES, ZONE_LABELS: ZONE_LABELS, LEVELS: LEVELS,
    freshDesign: freshDesign, freshState: freshState, getLevel: getLevel,
    placedItems: placedItems, checkRequirement: checkRequirement,
    evaluate: evaluate, settle: settle, grade: grade
  };
});
