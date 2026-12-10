/* ==========================================================================
   Приложение: экраны, навигация, итоги
   ========================================================================== */

(function () {
  'use strict';

  var TOPIC = window.TOPIC_DOCS;

  /* Фотография разработчика. Файла может не быть — тогда показываем инициалы.
     Кадрирование «лицо и плечи» и круглая рамка делаются стилями. */
  var DEV_PHOTO = 'img/developer.jpg';
  var DEV_NAME  = 'Павлов Богдан Иванович';

  var $ = function (id) { return document.getElementById(id); };

  var ui = {
    topbar:      $('topbar'),
    topbarTitle: $('topbar-title'),
    back:        $('btn-back'),
    logout:      $('btn-logout'),
    userName:    $('user-name'),
    userAvatar:  $('user-avatar'),

    screens: {
      welcome: $('screen-welcome'),
      levels:  $('screen-levels'),
      game:    $('screen-game'),
      profile: $('screen-profile'),
      result:  $('screen-result')
    },

    profileBtn:  $('btn-profile'),
    profileCard: $('profile-card'),
    achGrid:     $('ach-grid'),
    achCount:    $('ach-count'),
    achBar:      $('ach-bar'),

    loginForm: $('form-login'),
    nameInput: $('input-name'),
    nameError: $('name-error'),
    greeting:  $('greeting'),

    levelsGrid: $('levels-grid'),
    overall:    $('overall'),

    result: $('result')
  };

  /* Уровень засчитывается и открывает следующий только при прохождении
     без единой ошибки. Оценка ниже пятёрки следующий уровень не открывает. */
  function isCleared(levelId) {
    var r = Store.getResult(levelId);
    return !!r && r.mistakes === 0;
  }

  /** Первый уровень открыт всегда, остальные — после чистого прохождения предыдущего */
  function isUnlocked(index) {
    return index === 0 || isCleared(TOPIC.levels[index - 1].id);
  }

  var current = { level: null, index: 0, lastResult: null };

  /* ============================ ЭКРАНЫ ============================ */

  function show(name, title) {
    Object.keys(ui.screens).forEach(function (k) {
      ui.screens[k].classList.toggle('is-active', k === name);
    });
    ui.topbar.classList.toggle('topbar--welcome', name === 'welcome');
    ui.back.hidden = (name === 'levels');          // список уровней — главный экран
    if (title) ui.topbarTitle.textContent = title;
    scrollToTop();
  }

  /**
   * Возврат к началу страницы при смене экрана.
   *
   * Словарную форму window.scrollTo({ top, behavior }) часть мобильных
   * браузеров не поддерживает и молча ничего не делает, поэтому используем
   * позиционный вызов и дополнительно сбрасываем scrollTop: на iOS
   * прокручивается documentElement, в старых WebView — body.
   * Сброс повторяем в следующем кадре, когда новый экран уже разложен.
   */
  function scrollToTop() {
    var reset = function () {
      window.scrollTo(0, 0);
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };
    reset();
    window.requestAnimationFrame(reset);
  }

  /* Из игры, профиля и с экрана результата возвращаемся к списку уровней */
  ui.back.addEventListener('click', openLevels);
  ui.profileBtn.addEventListener('click', openProfile);

  /* ============================ ВХОД ============================== */

  ui.loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = ui.nameInput.value.trim();
    if (name.length < 2) {
      ui.nameError.textContent = 'Введите имя — минимум 2 символа.';
      ui.nameInput.focus({ preventScroll: true });
      return;
    }
    ui.nameError.textContent = '';
    Store.setName(name);
    applyUser(name);
    openLevels();
  });

  ui.nameInput.addEventListener('input', function () { ui.nameError.textContent = ''; });

  ui.logout.addEventListener('click', function () {
    if (!window.confirm('Выйти и очистить сохранённый прогресс?')) return;
    Store.reset();
    ui.nameInput.value = '';
    show('welcome');
    ui.nameInput.focus({ preventScroll: true });
  });

  function applyUser(name) {
    ui.userName.textContent = name;
    ui.userAvatar.textContent = name.charAt(0).toUpperCase();
    ui.greeting.textContent = 'Привет, ' + name + '!';
  }

  /* ============================ УРОВНИ ============================ */

  function openLevels() {
    renderLevels();
    show('levels', 'Уровни');
  }

  function renderLevels() {
    ui.levelsGrid.innerHTML = '';

    TOPIC.levels.forEach(function (level, i) {
      ui.levelsGrid.appendChild(levelCard(level, i));
    });

    renderOverall();
  }

  function levelCard(level, i) {
    var res = Store.getResult(level.id);
    var open = isUnlocked(i);
    var cleared = isCleared(level.id);

    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'level' + (open ? '' : ' is-locked');
    card.disabled = !open;

    var top = document.createElement('div');
    top.className = 'level__top';
    var num = document.createElement('span');
    num.className = 'level__num';
    num.textContent = 'Уровень ' + (i + 1);
    top.appendChild(num);
    top.appendChild(open ? gradeChip(res ? res.grade : null) : lockChip());

    var name = document.createElement('div');
    name.className = 'level__name';
    name.textContent = level.name;

    var desc = document.createElement('p');
    desc.className = 'level__desc';
    desc.textContent = level.desc;

    var meta = document.createElement('div');
    meta.className = 'level__meta';
    meta.textContent = levelStatus(level, i, res, open, cleared);

    card.appendChild(top);
    card.appendChild(name);
    card.appendChild(desc);
    card.appendChild(meta);

    if (cleared) {
      card.classList.add('has-stamp');          // освобождаем место под штамп
      var stamp = document.createElement('span');
      stamp.className = 'passed-stamp';
      stamp.textContent = 'без ошибок';
      card.appendChild(stamp);
    }

    if (open) {
      card.addEventListener('click', function () { openGame(level, i); });
    } else {
      card.title = 'Пройдите уровень ' + i + ' без ошибок, чтобы открыть этот';
    }
    return card;
  }

  /** Строка состояния под описанием уровня */
  function levelStatus(level, i, res, open, cleared) {
    if (!open) return 'Закрыт · откроется, когда уровень ' + i + ' будет пройден без ошибок';
    if (cleared) return res.score + ' из ' + res.max + ' очков';
    if (res) return 'Лучший результат: ' + res.percent + '% · ошибок было ' + res.mistakes +
                    ' — пройди начисто, чтобы открыть следующий';
    return 'Ещё не пройден';
  }

  function lockChip() {
    var chip = document.createElement('span');
    chip.className = 'grade-chip grade-chip--locked';
    chip.textContent = '🔒';
    chip.title = 'Уровень закрыт';
    return chip;
  }

  function renderOverall() {
    var cleared = 0, done = 0, percentSum = 0;
    TOPIC.levels.forEach(function (lvl) {
      var r = Store.getResult(lvl.id);
      if (r) { done++; percentSum += r.percent; }
      if (isCleared(lvl.id)) cleared++;
    });

    ui.overall.innerHTML = '';

    if (!done) {
      ui.overall.textContent = 'Пройди первый уровень — здесь появится твоя оценка.';
      return;
    }

    var percent = Math.round(percentSum / done);

    var chip = document.createElement('div');
    chip.className = 'overall__grade';
    chip.textContent = Game.gradeOf(percent);

    var text = document.createElement('div');
    text.innerHTML = '<b>Итог:</b> пройдено без ошибок ' + cleared + ' из ' +
      TOPIC.levels.length + ' уровней, средний результат ' + percent + '%.';

    ui.overall.appendChild(chip);
    ui.overall.appendChild(text);
  }

  function gradeChip(grade) {
    var chip = document.createElement('span');
    chip.className = 'grade-chip' + (grade ? ' grade-chip--' + grade : '');
    chip.textContent = grade || '—';
    chip.title = grade ? 'Оценка: ' + grade : 'Уровень ещё не пройден';
    return chip;
  }

  /* ============================ ПРОФИЛЬ =========================== */

  function openProfile() {
    renderProfile();
    show('profile', 'Профиль');
  }

  function renderProfile() {
    var name = Store.getName() || 'Студент';
    var cleared = clearedCount();
    var done = 0, percentSum = 0;
    TOPIC.levels.forEach(function (lvl) {
      var r = Store.getResult(lvl.id);
      if (r) { done++; percentSum += r.percent; }
    });

    /* --- карточка студента --- */
    ui.profileCard.innerHTML = '';

    var avatar = document.createElement('div');
    avatar.className = 'profile__avatar';
    avatar.textContent = name.charAt(0).toUpperCase();

    var head = document.createElement('div');
    head.className = 'profile__head';
    head.innerHTML =
      '<h3 class="profile__name">' + escapeHtml(name) + '</h3>' +
      '<p class="profile__sub">Обучающийся по профессии 09.01.03 «Оператор информационных систем и ресурсов»</p>';

    var stats = document.createElement('div');
    stats.className = 'profile__stats';
    stats.appendChild(statBox(cleared + ' / ' + TOPIC.levels.length, 'без ошибок'));
    stats.appendChild(statBox(String(done), 'пройдено'));
    stats.appendChild(statBox(done ? String(Game.gradeOf(Math.round(percentSum / done))) : '—', 'оценка'));
    stats.appendChild(statBox(Achievements.count() + ' / ' + Achievements.LIST.length, 'достижений'));

    var body = document.createElement('div');
    body.className = 'profile__body';
    body.appendChild(head);
    body.appendChild(stats);

    ui.profileCard.appendChild(avatar);
    ui.profileCard.appendChild(body);

    /* --- сетка достижений --- */
    var earned = Achievements.earned();
    var got = Achievements.count();

    ui.achCount.textContent = got + ' из ' + Achievements.LIST.length;
    ui.achBar.style.width = (got / Achievements.LIST.length * 100) + '%';

    ui.achGrid.innerHTML = '';
    Achievements.LIST.forEach(function (a) {
      ui.achGrid.appendChild(achievementCard(a, earned[a.id]));
    });
  }

  /** Полученное достижение — цветное, ещё не полученное — серое */
  function achievementCard(a, when) {
    var li = document.createElement('li');
    li.className = 'ach__item' + (when ? ' is-earned' : ' is-locked');

    var icon = document.createElement('span');
    icon.className = 'ach__icon';
    icon.textContent = a.icon;
    icon.setAttribute('aria-hidden', 'true');

    var body = document.createElement('div');
    body.className = 'ach__body';

    var name = document.createElement('div');
    name.className = 'ach__name';
    name.textContent = a.name;

    var how = document.createElement('p');
    how.className = 'ach__how';
    how.textContent = a.how;

    body.appendChild(name);
    body.appendChild(how);

    var mark = document.createElement('span');
    mark.className = 'ach__mark';
    mark.textContent = when ? 'получено ' + formatDate(when) : 'не получено';

    body.appendChild(mark);
    li.appendChild(icon);
    li.appendChild(body);
    return li;
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
  }

  /* ============================= ИГРА ============================= */

  function openGame(level, index) {
    current.level = level;
    current.index = index;
    $('hud').style.setProperty('--tc-light', TOPIC.color);
    $('hud').style.setProperty('--tc-dark', TOPIC.colorDark);
    Game.start(TOPIC, level);
    show('game', 'Уровень ' + (index + 1) + ' · ' + level.name);
  }

  /* =========================== РЕЗУЛЬТАТ ========================== */

  function showResult(res) {
    current.lastResult = res;

    /* Прежний результат читаем до сохранения: достижение «Второе дыхание»
       даётся за чистое прохождение уровня, на котором раньше ошибались. */
    var prev = Store.getResult(res.levelId);
    var hadMistakesBefore = !!prev && prev.mistakes > 0;

    var isRecord = Store.saveResult(res.levelId, {
      score: res.score, max: res.max, percent: res.percent,
      grade: res.grade, mistakes: res.mistakes, date: res.date
    });

    ui.result.innerHTML = '';

    /* Уровень зачтён только без единой ошибки — это же открывает следующий */
    var clean = res.mistakes === 0;
    var next = TOPIC.levels[current.index + 1];

    var title, sub;
    if (clean) {
      title = 'Безупречно!';
      sub = next ? 'Уровень зачтён. Следующий уровень открыт.'
                 : 'Уровень зачтён. Это был последний уровень тренажёра.';
    } else {
      title = 'Уровень не зачтён';
      sub = 'Ошибок: ' + res.mistakes + '. Чтобы открыть следующий уровень, ' +
            'пройди этот без единой ошибки — разбор ниже.';
    }

    var head = document.createElement('div');
    head.className = 'result__head';
    var h = document.createElement('h2');
    h.className = 'result__title';
    h.textContent = title;
    var p = document.createElement('p');
    p.className = 'result__sub';
    p.textContent = sub;
    head.appendChild(h);
    head.appendChild(p);
    ui.result.appendChild(head);

    ui.result.appendChild(gradeRing(res));

    if (isRecord) {
      var rec = document.createElement('p');
      rec.className = 'result__record';
      rec.textContent = 'Это твой лучший результат на этом уровне.';
      ui.result.appendChild(rec);
    }

    var stats = document.createElement('div');
    stats.className = 'result__stats';
    stats.appendChild(statBox(res.score + ' / ' + res.max, 'очки'));
    stats.appendChild(statBox(res.percent + '%', 'выполнено'));
    stats.appendChild(statBox(String(res.mistakes), 'ошибок'));
    stats.appendChild(statBox(formatTime(res.seconds), 'время'));
    ui.result.appendChild(stats);

    if (res.review.length) {
      ui.result.appendChild(sectionTitle('Разбор полей, где были ошибки'));
      var list = document.createElement('ul');
      list.className = 'review';
      res.review.forEach(function (item) {
        var li = document.createElement('li');
        li.className = 'review__item';
        li.innerHTML =
          '<span class="review__name">' + escapeHtml(item.name) +
          ' — попыток: ' + item.attempts + '</span>' +
          '<span class="review__note">' + item.explain + '</span>';
        if (item.refs && item.refs.length) li.appendChild(Game.refsBlock(item.refs));
        list.appendChild(li);
      });
      ui.result.appendChild(list);
    } else {
      ui.result.appendChild(sectionTitle('Разбор'));
      var clean = document.createElement('ul');
      clean.className = 'review';
      clean.innerHTML = '<li class="review__item review__item--clean">' +
        '<span class="review__name">Все поля заполнены с первой попытки.</span></li>';
      ui.result.appendChild(clean);
    }

    if (res.traps.length) {
      ui.result.appendChild(sectionTitle('Почему эти карточки сюда не подходят'));
      var traps = document.createElement('ul');
      traps.className = 'review';
      res.traps.forEach(function (t) {
        var li = document.createElement('li');
        li.className = 'review__item';
        li.innerHTML =
          '<span class="review__name">' + escapeHtml(t.tag || t.text) + '</span>' +
          '<span class="review__note">' + escapeHtml(t.note) + '</span>';
        if (t.refs && t.refs.length) li.appendChild(Game.refsBlock(t.refs));
        traps.appendChild(li);
      });
      ui.result.appendChild(traps);
    }

    var actions = document.createElement('div');
    actions.className = 'result__actions';

    var again = button(clean ? 'Пройти заново' : 'Попробовать ещё раз',
                       clean ? 'btn--soft' : 'btn--primary', function () {
      openGame(current.level, current.index);
    });
    actions.appendChild(again);

    if (clean && next) {
      actions.appendChild(button('Следующий уровень →', 'btn--primary', function () {
        openGame(next, current.index + 1);
      }));
    }
    actions.appendChild(button('К уровням', 'btn--ghost', openLevels));

    ui.result.appendChild(actions);

    /* Тренажёр пройден целиком — отмечаем это отдельно */
    if (clean && allCleared()) {
      var done = document.createElement('p');
      done.className = 'result__record';
      done.style.marginTop = '26px';
      done.textContent = 'Все ' + TOPIC.levels.length + ' уровней пройдены без ошибок. Поздравляем!';
      ui.result.appendChild(done);
    }

    show('result', 'Результат · ' + current.level.name);

    Achievements.onLevelDone({
      levelId: res.levelId,
      clean: clean,
      seconds: res.seconds,
      theoryOpened: res.theoryOpened,
      hadMistakesBefore: hadMistakesBefore,
      gradeFives: gradeFives(),
      cleared: clearedCount(),
      total: TOPIC.levels.length
    });

    /* Конфетти только за уровень, пройденный без ошибок */
    if (clean) {
      window.setTimeout(function () { Confetti.fire(confettiColors(), 1.5); }, 260);
    }
  }

  /** Кольцо с оценкой: заполнение показывает процент выполнения */
  function gradeRing(res) {
    var R = 66, C = 2 * Math.PI * R;

    var wrap = document.createElement('div');
    wrap.className = 'result__ring';
    wrap.dataset.grade = res.grade;

    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '150');
    svg.setAttribute('height', '150');
    svg.setAttribute('viewBox', '0 0 150 150');

    var track = document.createElementNS(ns, 'circle');
    track.setAttribute('class', 'result__ring-track');
    track.setAttribute('cx', '75'); track.setAttribute('cy', '75'); track.setAttribute('r', String(R));

    var fill = document.createElementNS(ns, 'circle');
    fill.setAttribute('class', 'result__ring-fill');
    fill.setAttribute('cx', '75'); fill.setAttribute('cy', '75'); fill.setAttribute('r', String(R));
    fill.setAttribute('stroke-dasharray', String(C));
    fill.setAttribute('stroke-dashoffset', String(C));      // старт с пустого кольца

    svg.appendChild(track);
    svg.appendChild(fill);
    wrap.appendChild(svg);

    var inner = document.createElement('div');
    inner.className = 'result__ring-inner';
    inner.innerHTML =
      '<span class="result__grade-num">' + res.grade + '</span>' +
      '<span class="result__grade-label">оценка</span>';
    wrap.appendChild(inner);

    /* заполняем на следующем кадре, чтобы сработал переход */
    window.requestAnimationFrame(function () {
      fill.setAttribute('stroke-dashoffset', String(C * (1 - res.percent / 100)));
    });

    return wrap;
  }

  /** Цвета бумажек: акцент темы плюс нейтральные праздничные */
  function confettiColors() {
    var themed = (Theme.get() === 'dark') ? TOPIC.colorDark : TOPIC.color;
    return [themed, '#5044d4', '#ffc93c', '#1a8a55', '#e8556d', '#3ec2e0'];
  }

  /** Блок «об авторе»: круглое фото, имя и зачем создан ресурс */
  function developerCard() {
    var box = document.createElement('section');
    box.className = 'dev';

    var photo = document.createElement('div');
    photo.className = 'dev__photo';

    var initials = document.createElement('span');
    initials.className = 'dev__initials';
    initials.textContent = 'ПБ';
    initials.setAttribute('aria-hidden', 'true');
    photo.appendChild(initials);

    var img = document.createElement('img');
    img.className = 'dev__img';
    img.src = DEV_PHOTO;
    img.alt = 'Фотография разработчика: ' + DEV_NAME;
    img.loading = 'lazy';
    img.addEventListener('error', function () { img.remove(); });  // файла нет — остаются инициалы
    photo.appendChild(img);

    var body = document.createElement('div');
    body.className = 'dev__body';
    body.innerHTML =
      '<span class="dev__label">Разработчик</span>' +
      '<h3 class="dev__name">' + escapeHtml(DEV_NAME) + '</h3>' +
      '<p class="dev__role">Автор электронного образовательного ресурса «Формуляр»</p>' +
      '<p class="dev__text">Ресурс создан как электронное средство обучения ' +
      'для отработки практического навыка оформления организационно-распорядительных ' +
      'документов. Перечень из тридцати реквизитов трудно удержать в голове, пока ' +
      'не разложишь их по настоящему бланку руками, — поэтому тренажёр даёт именно ' +
      'практику: студент сам собирает документ, сразу получает разбор каждой ошибки ' +
      'со ссылкой на пункт стандарта, а следующий уровень открывается только после ' +
      'безупречного прохождения предыдущего.</p>' +
      '<p class="dev__feedback">' +
        '<span>Если у вас есть пожелания по развитию учебного симулятора, то напишите мне:</span>' +
        '<a class="btn btn--primary" href="https://forms.yandex.ru/u/6b19566549af4760ff3c7d00" ' +
          'target="_blank" rel="noopener noreferrer">Написать мне</a>' +
      '</p>';

    box.appendChild(photo);
    box.appendChild(body);
    return box;
  }

  /** Пройдены ли начисто все уровни */
  function allCleared() {
    return TOPIC.levels.every(function (lvl) { return isCleared(lvl.id); });
  }

  function clearedCount() {
    return TOPIC.levels.filter(function (lvl) { return isCleared(lvl.id); }).length;
  }

  /** Сколько уровней сдано на пятёрку */
  function gradeFives() {
    return TOPIC.levels.filter(function (lvl) {
      var r = Store.getResult(lvl.id);
      return r && r.grade === 5;
    }).length;
  }

  function statBox(value, label) {
    var box = document.createElement('div');
    box.className = 'result__stat';
    box.innerHTML = '<b>' + escapeHtml(value) + '</b><span>' + escapeHtml(label) + '</span>';
    return box;
  }

  function sectionTitle(text) {
    var h = document.createElement('h3');
    h.className = 'result__section-title';
    h.textContent = text;
    return h;
  }

  function button(text, cls, handler) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + cls;
    b.textContent = text;
    b.addEventListener('click', handler);
    return b;
  }

  function formatTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return m ? m + ' мин ' + s + ' с' : s + ' с';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ============================ ЗАПУСК ============================ */

  Game.init({
    board:       $('board'),
    bank:        $('bank'),
    dragLayer:   $('drag-layer'),
    toast:       $('toast'),
    theory:      $('theory'),
    theoryBody:  $('theory-body'),
    hudLevel:    $('hud-level'),
    hudTask:     $('hud-task'),
    hudScore:    $('hud-score'),
    hudFilled:   $('hud-filled'),
    hudMistakes: $('hud-mistakes'),
    hudProgress: $('hud-progress'),
    restart:     $('btn-restart'),
    feedback:     $('feedback'),
    feedbackIcon: $('feedback-icon'),
    feedbackText: $('feedback-text'),
    mistakes:      $('mistakes'),
    mistakesList:  $('mistakes-list'),
    mistakesCount: $('mistakes-count')
  }, showResult);

  // Панель остаётся одного размера, чтобы кнопка сброса всегда была доступна.
  function bindZoom() {
    var key = 'sim-trainer-zoom';
    var panel = document.createElement('div');
    panel.className = 'zoom-controls';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Масштаб сайта и заданий');
    panel.innerHTML =
      '<button type="button" aria-label="Уменьшить масштаб" title="Уменьшить масштаб">А−</button>' +
      '<button type="button" title="Сбросить масштаб до 100%"><span aria-live="polite"></span></button>' +
      '<button type="button" aria-label="Увеличить масштаб" title="Увеличить масштаб">А+</button>';
    ui.topbar.insertBefore(panel, ui.topbar.querySelector('.theme-toggle'));
    var buttons = panel.querySelectorAll('button');
    var value = panel.querySelector('span');
    var scale = 100;

    function apply(percent) {
      scale = percent;
      document.documentElement.style.setProperty('--page-scale', scale / 100);
      value.textContent = scale + '%';
      buttons[1].setAttribute('aria-label', 'Масштаб ' + scale + '%. Сбросить до 100%');
      buttons[0].disabled = scale === 100;
      buttons[2].disabled = scale === 200;
    }

    function change(percent) {
      apply(percent);
      try { localStorage.setItem(key, String(scale)); } catch (e) { /* приватный режим */ }
    }

    var savedScale;
    try { savedScale = Number(localStorage.getItem(key)); } catch (e) { /* без сохранения */ }
    apply([100, 125, 150, 175, 200].includes(savedScale) ? savedScale : 100);
    buttons[0].onclick = function () { change(scale - 25); };
    buttons[1].onclick = function () { change(100); };
    buttons[2].onclick = function () { change(scale + 25); };
    ui.topbar.hidden = false;
  }

  bindZoom();
  Theme.bind();
  Confetti.init($('confetti'));
  Achievements.init($('ach-pop'));

  /* Достижение «Ночная смена» — за осознанное переключение, а не за
     тему, сохранённую с прошлого раза. Слушатель добавляется после
     Theme.bind(), поэтому читает уже переключённое состояние. */
  Array.prototype.forEach.call(document.querySelectorAll('.theme-toggle'), function (btn) {
    btn.addEventListener('click', function () {
      if (Theme.get() === 'dark') Achievements.onDarkTheme();
    });
  });

  /* Карточка разработчика открыта всегда и стоит первой на главном экране,
     выше приветствия. Собирается один раз: renderLevels её не трогает. */
  ui.screens.levels.insertBefore(developerCard(), ui.screens.levels.firstChild);

  var saved = Store.getName();
  if (saved) {
    ui.nameInput.value = saved;
    applyUser(saved);
    openLevels();
  } else {
    show('welcome');
    ui.nameInput.focus({ preventScroll: true });
  }
})();
