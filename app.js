/* app.js — UI 控制层 + 本地仓储：只负责渲染、事件与存档，业务规则全部来自 GameCore。 */
(function () {
  'use strict';

  var C = window.GameCore;
  var SAVE_KEY = 'house-design-game-v1';
  var SOUND_KEY = 'house-design-game-sound';

  var state, review, selectedFurniture, soundOn, audioCtx, resetArmed, toastTimer;

  var $ = function (id) { return document.getElementById(id); };
  var TAG_CN = {
    sofa: '坐具', bed: '床具', desk: '工作', chair: '座椅', bookshelf: '收纳',
    plant: '绿植', lamp: '灯具', rug: '软装', tv: '电器', art: '装饰',
    table: '桌几', cabinet: '收纳', easel: '装饰'
  };
  var money = function (n) { return '¥' + Number(n).toLocaleString('zh-CN'); };

  /* ---------- 仓储层：localStorage + 边界校验 + 损坏回退 ---------- */
  function validState(s) {
    if (!s || typeof s !== 'object') return false;
    if (!Number.isInteger(s.level) || s.level < 0 || s.level > C.LEVELS.length) return false;
    if (!Number.isInteger(s.money) || s.money < 0) return false;
    if (!Number.isInteger(s.redos) || s.redos < 0) return false;
    var d = s.design;
    if (!d || !C.WALL_BY_ID[d.wall] || !C.FLOOR_BY_ID[d.floor]) return false;
    if (!Array.isArray(d.cells) || d.cells.length !== C.ZONES.length) return false;
    return d.cells.every(function (id) { return id === null || !!C.FURNITURE_BY_ID[id]; });
  }

  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return C.freshState();
      var parsed = JSON.parse(raw);
      if (!validState(parsed)) return C.freshState();
      parsed.finished = parsed.level >= C.LEVELS.length;   // 派生状态不信任存档
      return parsed;
    } catch (e) {
      return C.freshState();
    }
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
    catch (e) { toast('存档写入失败，本局进度可能不会保留'); }
  }

  /* ---------- 提示与音效 ---------- */
  function toast(msg, isErr) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2200);
  }

  function handleError(e) {
    var msg = e && e.message ? e.message : '操作失败，请重试';
    if (e && e.code === 'UNKNOWN_REQUIREMENT') msg = '关卡配置异常';
    toast(msg, true);
  }

  function tone(freq, dur, type, delay) {
    if (!soundOn) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      osc.connect(gain); gain.connect(audioCtx.destination);
      var t = audioCtx.currentTime + (delay || 0);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.10, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.start(t); osc.stop(t + dur + 0.02);
    } catch (e) { /* 音效不可用不影响游戏 */ }
  }

  var sfx = {
    click: function () { tone(520, 0.09, 'triangle'); },
    place: function () { tone(660, 0.10, 'sine'); tone(880, 0.12, 'sine', 0.06); },
    approve: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, 'sine', i * 0.11); }); },
    reject: function () { tone(330, 0.20, 'triangle'); tone(247, 0.28, 'triangle', 0.16); }
  };

  /* ---------- 状态变更统一入口 ---------- */
  function change(fn, sound) {
    try {
      fn();
      review = null;               // 设计变了，上一次验收结果作废
      save();
      renderAll();
      if (sound) sound();
    } catch (e) { handleError(e); }
  }

  function placeFurniture(id, index) {
    if (!C.FURNITURE_BY_ID[id]) throw new C.GameError('INVALID_FURNITURE', '不认识的家具');
    if (!Number.isInteger(index) || index < 0 || index >= C.ZONES.length) {
      throw new C.GameError('INVALID_CELL', '格子位置不合法');
    }
    change(function () { state.design.cells[index] = id; }, sfx.place);
  }

  function moveFurniture(from, to) {
    if (!Number.isInteger(from) || !Number.isInteger(to) ||
        from < 0 || to < 0 || from >= C.ZONES.length || to >= C.ZONES.length) return;
    if (from === to) return;
    change(function () {
      var cells = state.design.cells, tmp = cells[to];
      cells[to] = cells[from]; cells[from] = tmp;
    }, sfx.place);
  }

  function removeFurniture(index) {
    change(function () { state.design.cells[index] = null; }, sfx.click);
  }

  /* ---------- 渲染 ---------- */
  function renderAll() {
    var level = state.finished ? C.LEVELS[C.LEVELS.length - 1] : C.getLevel(state.level);
    renderHUD();
    renderClient(level);
    renderRequirements(level);
    renderPalettes();
    renderRoom(level);
    renderCatalog();
    if (state.finished) showFinish();
  }

  function renderHUD() {
    $('stat-level').textContent = Math.min(state.level + 1, C.LEVELS.length) + ' / ' + C.LEVELS.length;
    $('stat-money').textContent = money(state.money);
    $('stat-redos').textContent = String(state.redos);
  }

  function renderClient(level) {
    $('client-card').innerHTML =
      '<div class="avatar">' + level.avatar + '</div>' +
      '<div><h3>' + level.client + ' <span class="role">· 第 ' + level.id + ' 位客户</span></h3>' +
      '<div class="role">委托项目：' + level.title + '</div>' +
      '<p class="quote">「' + level.intro + '」</p></div>';
    $('reward-note').innerHTML = '💰 本单奖金 <b>' + money(level.reward) + '</b> ｜ 返工扣款 <b>' +
      money(level.penalty) + '</b>（累计奖金不足时最多扣到 0）';
    $('btn-submit').disabled = state.finished;
    $('btn-submit').textContent = state.finished ? '已全部通关 🏆' : '交给客户验收 →';
  }

  function renderRequirements(level) {
    $('requirements').innerHTML = level.requirements.map(function (req, i) {
      var r = review && review.results[i];
      var cls = r ? (r.passed ? ' ok' : ' fail') : '';
      var mark = r ? (r.passed ? '✓' : '✗') : '○';
      return '<div class="requirement' + cls + '"><span class="mark">' + mark + '</span><span>' +
        req.label + '</span></div>';
    }).join('');
    $('submit-hint').textContent = review && !review.passed
      ? '按红色条目修改后，再交客户验收一次。'
      : '拖家具到房间格子、配好墙地色后提交。';
  }

  function renderPalettes() {
    $('wall-colors').innerHTML = C.WALL_COLORS.map(function (c) {
      return '<button class="swatch' + (state.design.wall === c.id ? ' active' : '') +
        '" data-wall="' + c.id + '" style="background:' + c.hex + '" title="' + c.name + '" aria-label="' + c.name + '"></button>';
    }).join('');
    $('floors').innerHTML = C.FLOORS.map(function (f) {
      return '<button class="floor-chip' + (state.design.floor === f.id ? ' active' : '') +
        '" data-floor="' + f.id + '"><span class="sq" style="background:' + f.hex + '"></span>' + f.name + '</button>';
    }).join('');
    var wall = C.WALL_BY_ID[state.design.wall], floor = C.FLOOR_BY_ID[state.design.floor];
    $('room-wall').style.setProperty('--wall', wall.hex);
    $('room-wall').style.setProperty('--wall-edge', wall.edge);
    $('room-floor').style.setProperty('--floor', floor.hex);
    $('room-floor').style.setProperty('--floor-line', floor.line);
    $('room-floor').className = 'room-floor ' + floor.kind;
  }

  function renderRoom(level) {
    $('room-title').textContent = level.title;
    $('room-sub').textContent = state.finished ? '全部委托已完成，恭喜！' :
      '当前客户：' + level.client + ' ｜ 已公开需求，照着清单布置即可';
    $('grid').innerHTML = state.design.cells.map(function (id, i) {
      var def = id ? C.FURNITURE_BY_ID[id] : null;
      var inner = def
        ? '<div class="placed" draggable="true" data-index="' + i + '" title="拖动可换位置">' +
            def.icon + '<span class="pname">' + def.name + '</span>' +
            '<button class="remove" data-remove="' + i + '" aria-label="移除' + def.name + '">×</button></div>'
        : '<span style="font-size:11px;color:rgba(60,58,53,.35)">' + C.ZONE_LABELS[C.ZONES[i]] + '</span>';
      return '<div class="cell' + (selectedFurniture ? ' clickable' : '') +
        '" data-index="' + i + '">' + inner + '</div>';
    }).join('');
    var used = C.placedItems(state.design).length;
    $('furniture-count').textContent = used + ' / ' + C.ZONES.length + ' 格';
  }

  function renderCatalog() {
    $('furniture-list').innerHTML = C.FURNITURE.map(function (f) {
      return '<div class="furniture-card' + (selectedFurniture === f.id ? ' selected' : '') +
        '" draggable="true" data-furniture="' + f.id + '" title="拖到房间，或点击后点格子">' +
        f.icon + '<span>' + f.name + '</span><small>' + (TAG_CN[f.id] || '家具') + '</small></div>';
    }).join('');
  }

  /* ---------- 结果浮层 ---------- */
  function showResult(html) {
    var el = $('result');
    el.innerHTML = '<div class="result-card">' + html + '</div>';
    el.classList.remove('hidden');
  }

  function hideResult() { $('result').classList.add('hidden'); $('result').innerHTML = ''; }

  function showFinish() {
    var g = C.grade(state.redos);
    showResult(
      '<div class="result-emoji">🏆</div><h2>全部委托完成！</h2>' +
      '<div class="grade">' + g.key + '</div>' +
      '<p class="say">' + g.text + '</p>' +
      '<div class="result-money plus">' + money(state.money) + '</div>' +
      '<p class="result-sub">累计奖金 · 共返工 ' + state.redos + ' 次</p>' +
      '<button class="primary-btn" data-act="restart">再玩一次</button>'
    );
  }

  function submit() {
    if (state.finished) return;
    try {
      if (C.placedItems(state.design).length === 0) {
        toast('房间还是空的哦，先摆点家具吧 🪴');
        return;
      }
      var level = C.getLevel(state.level);
      var result = C.evaluate(level, state.design);
      var outcome = C.settle(state, result.passed);
      state = outcome.state;
      review = result.passed ? null : result;
      selectedFurniture = null;
      save();
      renderAll();

      if (result.passed) {
        sfx.approve();
        if (state.finished) return;           // renderAll 已弹出通关结算
        showResult(
          '<div class="result-emoji">🎉</div><h2>客户满意，成交！</h2>' +
          '<p class="say">「' + level.approve + '」<br>— ' + level.client + '</p>' +
          '<div class="result-money plus">+' + money(outcome.delta) + '</div>' +
          '<p class="result-sub">累计奖金 ' + money(state.money) + ' · 即将进入第 ' + (state.level + 1) + ' 关</p>' +
          '<button class="primary-btn" data-act="next">进入下一关 →</button>'
        );
      } else {
        sfx.reject();
        showResult(
          '<div class="result-emoji">😕</div><h2>客户摇了摇头</h2>' +
          '<p class="say">「' + level.reject + '」<br>— ' + level.client + '</p>' +
          '<div class="result-money minus">-' + money(Math.abs(outcome.delta)) + '</div>' +
          '<p class="result-sub">累计奖金 ' + money(state.money) + ' · 留在本关重新设计</p>' +
          '<div class="result-list"><p>未达成的需求（' + result.failed.length + ' 项）</p><ul>' +
          result.failed.map(function (r) { return '<li>' + r.label + '</li>'; }).join('') +
          '</ul></div>' +
          '<button class="primary-btn" data-act="retry">重新设计</button>'
        );
      }
    } catch (e) { handleError(e); }
  }

  /* ---------- 事件绑定（委托，渲染后可直接使用） ---------- */
  function dragPayload(e, data) {
    try { e.dataTransfer.setData('text/plain', JSON.stringify(data)); e.dataTransfer.effectAllowed = 'copyMove'; }
    catch (err) { /* 老浏览器兜底：允许点选模式 */ }
  }

  function readPayload(e) {
    try {
      var raw = e.dataTransfer.getData('text/plain');
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  }

  function bind() {
    $('furniture-list').addEventListener('dragstart', function (e) {
      var card = e.target.closest('.furniture-card');
      if (!card) return;
      dragPayload(e, { kind: 'new', id: card.dataset.furniture });
    });
    $('furniture-list').addEventListener('click', function (e) {
      var card = e.target.closest('.furniture-card');
      if (!card) return;
      var id = card.dataset.furniture;
      selectedFurniture = selectedFurniture === id ? null : id;
      sfx.click();
      renderRoom(C.getLevel(Math.min(state.level, C.LEVELS.length - 1)));
      renderCatalog();
    });

    var grid = $('grid');
    grid.addEventListener('dragstart', function (e) {
      var placed = e.target.closest('.placed');
      if (!placed) return;
      dragPayload(e, { kind: 'move', from: Number(placed.dataset.index) });
    });
    grid.addEventListener('dragover', function (e) {
      var cell = e.target.closest('.cell');
      if (!cell) return;
      e.preventDefault();
      cell.classList.add('drag-over');
    });
    grid.addEventListener('dragleave', function (e) {
      var cell = e.target.closest('.cell');
      if (cell) cell.classList.remove('drag-over');
    });
    grid.addEventListener('drop', function (e) {
      var cell = e.target.closest('.cell');
      if (!cell) return;
      e.preventDefault();
      cell.classList.remove('drag-over');
      var data = readPayload(e);
      if (!data) { toast('拖拽数据读取失败，试试点选家具再点格子', true); return; }
      var index = Number(cell.dataset.index);
      if (data.kind === 'new') placeFurniture(data.id, index);
      else if (data.kind === 'move') moveFurniture(data.from, index);
    });
    grid.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-remove]');
      if (rm) { removeFurniture(Number(rm.dataset.remove)); return; }
      var cell = e.target.closest('.cell');
      if (!cell || !selectedFurniture) return;
      placeFurniture(selectedFurniture, Number(cell.dataset.index));
    });

    $('wall-colors').addEventListener('click', function (e) {
      var b = e.target.closest('[data-wall]');
      if (!b) return;
      change(function () { state.design.wall = b.dataset.wall; }, sfx.click);
    });
    $('floors').addEventListener('click', function (e) {
      var b = e.target.closest('[data-floor]');
      if (!b) return;
      change(function () { state.design.floor = b.dataset.floor; }, sfx.click);
    });

    $('btn-submit').addEventListener('click', submit);
    $('btn-clear').addEventListener('click', function () {
      change(function () { state.design.cells = [null, null, null, null, null, null]; }, sfx.click);
      toast('已清空房间家具，配色保留');
    });
    $('result').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var act = btn.dataset.act;
      hideResult();
      if (act === 'restart') {
        state = C.freshState(); review = null; selectedFurniture = null;
        save(); renderAll(); toast('新的一局开始啦！');
      }
      sfx.click();
    });
    $('btn-sound').addEventListener('click', function () {
      soundOn = !soundOn;
      $('btn-sound').textContent = soundOn ? '🔊' : '🔇';
      try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (e) { /* 忽略 */ }
      if (soundOn) sfx.click();
    });
    $('btn-reset').addEventListener('click', function () {
      if (!resetArmed) {
        resetArmed = true;
        $('btn-reset').textContent = '确定重来？再点一次';
        setTimeout(function () { resetArmed = false; $('btn-reset').textContent = '重新开始'; }, 4500);
        return;
      }
      resetArmed = false;
      $('btn-reset').textContent = '重新开始';
      hideResult();
      state = C.freshState(); review = null; selectedFurniture = null;
      save(); renderAll(); toast('已重新开始，祝你好运！');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && selectedFurniture) {
        selectedFurniture = null;
        renderRoom(C.getLevel(Math.min(state.level, C.LEVELS.length - 1)));
        renderCatalog();
      }
    });
  }

  /* ---------- 启动 ---------- */
  function init() {
    state = load();
    review = null;
    selectedFurniture = null;
    try { soundOn = localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { soundOn = true; }
    $('btn-sound').textContent = soundOn ? '🔊' : '🔇';
    bind();
    renderAll();
  }

  init();
})();
