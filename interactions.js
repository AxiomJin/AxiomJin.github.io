(() => {
  'use strict';

  const form = document.querySelector('[data-meeting-form]');
  if (!form) return;
  const data = window.HOMEPAGE_DATA || {};
  const $ = (selector) => form.querySelector(selector);
  const calendar = document.querySelector('#cal-grid');
  const mobileCalendar = document.querySelector('#cal-list');
  const dateInput = $('#meeting-date');
  const timeInput = $('#meeting-time');
  const durationInput = $('#meeting-duration');
  const status = $('#meeting-status');
  const submit = $('#meeting-submit');
  const selection = document.querySelector('#meeting-selection strong');
  const fallback = $('#meeting-fallback');
  const fallbackText = $('#meeting-fallback-text');
  const previous = document.querySelector('#cal-prev');
  const next = document.querySelector('#cal-next');
  const todayButton = document.querySelector('#cal-today');
  const weekLabel = document.querySelector('#week-label');
  const editor = document.querySelector('#cal-editor');
  const editorForm = document.querySelector('#cal-editor-form');
  const editorDate = document.querySelector('#cal-editor-date');
  const editorStart = document.querySelector('#cal-editor-start');
  const editorEnd = document.querySelector('#cal-editor-end');
  const editorDuration = document.querySelector('#cal-editor-duration');
  const editorError = document.querySelector('#cal-editor-error');
  const editorSave = document.querySelector('#cal-editor-save');
  const editTime = $('#meeting-edit-time');
  // each calendar day runs 10:00 -> 01:00 the next morning (minutes since that day's midnight, so up to 1500)
  const VIEW_START = 10 * 60;
  const VIEW_END = 25 * 60;
  const VIEW_SPAN = VIEW_END - VIEW_START;
  const STEP = 30;
  const MAX_DURATION = VIEW_SPAN;
  const BOOK_DAYS = 27;
  const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const pct = (minutes) => `${(minutes / VIEW_SPAN) * 100}%`;
  let weekOffset = 0;
  let selectedDate = '';
  let selectedTime = '';
  let mobileDay = '';
  let needsReselection = false;
  let userChose = false;
  let submitting = false;
  let drag = null;
  let suppressClick = false;
  let pendingRender = false;

  const localDate = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  const chinaDate = () => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  let todayValue = chinaDate();
  let busy = [];
  let scheduleLoaded = false;
  const dayDate = (value) => new Date(`${value}T12:00:00Z`);
  const addDays = (value, days) => localDate(new Date(dayDate(value).getTime() + days * 86400000));
  const weekdayIndex = (value) => (dayDate(value).getUTCDay() + 6) % 7;
  const weekdayName = (value) => WEEKDAYS[weekdayIndex(value)];
  const maxWeek = () => Math.floor((weekdayIndex(todayValue) + BOOK_DAYS) / 7);
  const weekDates = () => {
    const monday = addDays(todayValue, weekOffset * 7 - weekdayIndex(todayValue));
    return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  };
  const isoWeek = (value) => {
    const thursday = dayDate(addDays(value, 3 - weekdayIndex(value)));
    return Math.floor((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1, 12)) / 604800000) + 1;
  };
  // clock text always wraps at midnight; anything before VIEW_START can only be the small hours after midnight
  const timeValue = (minutes) => {
    const wrapped = ((minutes % 1440) + 1440) % 1440;
    return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
  };
  const toMinutes = (time) => {
    if (!/^\d{2}:\d{2}$/.test(time || '')) return NaN;
    const value = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    return value < VIEW_START ? value + 1440 : value;
  };
  const clockLabel = (minutes) => (minutes >= 1440 ? `次日 ${timeValue(minutes)}` : timeValue(minutes));
  const startAt = (value, minutes) => Date.parse(`${value}T00:00:00+08:00`) + minutes * 60000;
  const duration = () => Number(durationInput.value);
  const bookableDay = (value) => value >= todayValue && value <= addDays(todayValue, BOOK_DAYS);
  const fits = (value, minutes, length = duration()) => {
    if (!value || !Number.isFinite(minutes) || !Number.isInteger(length) || length < 1 || length > VIEW_SPAN || !bookableDay(value) || minutes % STEP || minutes < VIEW_START || minutes + length > VIEW_END) return false;
    const start = startAt(value, minutes);
    const end = start + length * 60000;
    return start > Date.now() && !busy.some((interval) => start < interval.end && end > interval.start);
  };
  const slotsForDate = (value, length = duration()) => {
    const slots = [];
    for (let minutes = VIEW_START; minutes < VIEW_END; minutes += STEP) if (fits(value, minutes, length)) slots.push(minutes);
    return slots;
  };
  const busyForDate = (value) => {
    const viewStart = startAt(value, VIEW_START);
    const viewEnd = startAt(value, VIEW_END);
    return busy
      .filter((interval) => interval.start < viewEnd && interval.end > viewStart)
      .map((interval) => ({ top: (Math.max(interval.start, viewStart) - viewStart) / 60000, bottom: (Math.min(interval.end, viewEnd) - viewStart) / 60000, start: interval.start, end: interval.end }));
  };
  const chinaTime = (timestamp) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(timestamp);

  const place = (node, top, height) => {
    node.style.top = pct(top);
    node.style.height = pct(height);
  };
  const eventNode = (kind, title, detail) => {
    const node = document.createElement('span');
    node.className = `cal-event ${kind}`;
    const name = document.createElement('b');
    name.textContent = title;
    const time = document.createElement('span');
    time.textContent = detail;
    node.append(name, time);
    return node;
  };

  const updateSelectionLabel = () => {
    selection.textContent = selectedDate && selectedTime ? `${selectedDate} · ${clockLabel(toMinutes(selectedTime))} · ${duration()} 分钟` : '请选择日期和时间';
    $('#meeting-duration-label').textContent = `${duration()} 分钟`;
    editTime.disabled = !selectedDate;
  };

  const makeBusy = (value, interval) => {
    const range = `${chinaTime(interval.start)}–${chinaTime(interval.end)}`;
    const node = eventNode('busy', '忙碌', range);
    node.title = `${value} ${range} · 忙碌（北京时间）`;
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `${value} ${range}，忙碌`);
    place(node, interval.top, interval.bottom - interval.top);
    return node;
  };

  const slotAt = (track, clientY) => {
    const rect = track.getBoundingClientRect();
    const index = Math.floor(((clientY - rect.top) / rect.height) * (VIEW_SPAN / STEP));
    return VIEW_START + Math.min(VIEW_SPAN / STEP - 1, Math.max(0, index)) * STEP;
  };
  const showGhost = (track, minutes, length) => {
    let ghost = track.querySelector('.cal-ghost');
    if (!ghost) {
      ghost = document.createElement('span');
      ghost.className = 'cal-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      track.append(ghost);
    }
    const ok = fits(track.dataset.date, minutes, length);
    ghost.classList.toggle('is-invalid', !ok);
    track.classList.toggle('no-drop', !ok);
    ghost.textContent = ok ? `${timeValue(minutes)}–${timeValue(minutes + length)}` : '';
    place(ghost, minutes - VIEW_START, Math.min(length, VIEW_END - minutes));
  };
  const hideGhost = (track) => {
    track.querySelector('.cal-ghost')?.remove();
    track.classList.remove('no-drop');
  };
  const flushRender = () => {
    if (!pendingRender) return;
    pendingRender = false;
    renderWeek(true);
  };

  const bindTrack = (track) => {
    track.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch') return;
      const minutes = slotAt(track, event.clientY);
      if (drag?.track === track) {
        if (minutes !== drag.start) drag.moved = true;
        if (drag.moved) drag.length = Math.min(MAX_DURATION, Math.max(STEP, minutes + STEP - drag.start));
        showGhost(track, drag.start, drag.length);
      } else if (!drag && !event.target.closest('.cal-event.mine')) showGhost(track, minutes, STEP);
    });
    track.addEventListener('pointerleave', () => { if (!drag) hideGhost(track); });
    track.addEventListener('pointerdown', (event) => {
      suppressClick = false;
      if (event.pointerType === 'touch' || event.button !== 0 || event.target.closest('.cal-event.mine')) return;
      drag = { track, start: slotAt(track, event.clientY), length: STEP, moved: false };
      track.setPointerCapture?.(event.pointerId);
    });
    const finish = (commit) => {
      if (drag?.track !== track) return;
      const { start, length, moved } = drag;
      drag = null;
      if (commit && moved) {
        suppressClick = true;
        pick(track.dataset.date, start, length);
      }
      flushRender();
    };
    track.addEventListener('pointerup', () => finish(true));
    track.addEventListener('pointercancel', () => { finish(false); hideGhost(track); });
    track.addEventListener('click', (event) => {
      if (suppressClick) { suppressClick = false; return; }
      const existing = event.target.closest('.cal-event.mine');
      if (existing) openEditor(selectedDate, toMinutes(selectedTime), duration());
      else pick(track.dataset.date, slotAt(track, event.clientY), STEP);
    });
  };

  const buildAxis = () => {
    const axis = document.createElement('div');
    axis.className = 'cal-axis';
    const track = document.createElement('div');
    track.className = 'cal-axis-track';
    for (let minutes = VIEW_START; minutes <= VIEW_END; minutes += 60) {
      const label = document.createElement('span');
      label.textContent = timeValue(minutes);
      label.dataset.minutes = String(minutes);
      label.style.top = pct(minutes - VIEW_START);
      track.append(label);
    }
    const now = document.createElement('span');
    now.className = 'cal-axis-now';
    now.hidden = true;
    track.append(now);
    axis.append(track);
    return axis;
  };

  const buildColumn = (value) => {
    const column = document.createElement('div');
    column.className = 'cal-col';
    const track = document.createElement('div');
    track.className = `cal-track${bookableDay(value) ? '' : ' is-off'}`;
    track.dataset.date = value;
    track.setAttribute('aria-label', `${value} ${weekdayName(value)}，点击空白处选择开始时间`);
    const past = document.createElement('i');
    past.className = 'cal-past';
    track.append(past);
    busyForDate(value).forEach((interval) => track.append(makeBusy(value, interval)));
    if (value === todayValue) {
      const now = document.createElement('i');
      now.className = 'cal-now';
      track.append(now);
    }
    bindTrack(track);
    column.append(track);
    return column;
  };

  const buildBody = (dates) => {
    const body = document.createElement('div');
    body.className = 'cal-body';
    body.style.setProperty('--days', String(dates.length));
    body.append(buildAxis(), ...dates.map(buildColumn));
    return body;
  };

  const updateNow = () => {
    const now = Date.now();
    document.querySelectorAll('.cal-track').forEach((track) => {
      const offset = Math.min(VIEW_SPAN, Math.max(0, (now - startAt(track.dataset.date, VIEW_START)) / 60000));
      track.querySelector('.cal-past').style.height = pct(offset);
      const line = track.querySelector('.cal-now');
      if (line) {
        line.hidden = offset <= 0 || offset >= VIEW_SPAN;
        line.style.top = pct(offset);
      }
    });
    const offset = (now - startAt(todayValue, VIEW_START)) / 60000;
    document.querySelectorAll('.cal-body').forEach((body) => {
      const visible = Boolean(body.querySelector(`.cal-track[data-date="${todayValue}"]`)) && offset > 0 && offset < VIEW_SPAN;
      const label = body.querySelector('.cal-axis-now');
      label.hidden = !visible;
      if (visible) {
        label.textContent = chinaTime(now);
        label.style.top = pct(offset);
      }
      body.querySelectorAll('.cal-axis-track span[data-minutes]').forEach((hour) => hour.classList.toggle('is-covered', visible && Math.abs(Number(hour.dataset.minutes) - VIEW_START - offset) < 14));
    });
  };

  const renderMobile = () => {
    const dates = weekDates();
    if (!dates.includes(mobileDay)) mobileDay = dates.includes(selectedDate) ? selectedDate : dates.find(bookableDay) || dates[0];
    const focused = mobileCalendar.contains(document.activeElement) ? document.activeElement.dataset.date : '';
    const strip = document.createElement('div');
    strip.className = 'cal-strip';
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', '选择日期');
    dates.forEach((value) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `day-btn${value === todayValue ? ' today' : ''}${bookableDay(value) ? '' : ' off'}`;
      button.dataset.date = value;
      button.setAttribute('aria-pressed', String(value === mobileDay));
      button.setAttribute('aria-label', `${value} ${weekdayName(value)}`);
      const dow = document.createElement('span');
      dow.className = 'day-dow';
      dow.textContent = weekdayName(value).slice(1);
      const number = document.createElement('span');
      number.className = 'day-num';
      number.textContent = String(dayDate(value).getUTCDate());
      button.append(dow, number);
      button.addEventListener('click', () => { mobileDay = value; syncSelection(); });
      strip.append(button);
    });
    const grid = document.createElement('div');
    grid.className = 'cal-grid is-day';
    grid.append(buildBody([mobileDay]));
    mobileCalendar.replaceChildren(strip, grid);
    if (focused) strip.querySelector(`[data-date="${focused}"]`)?.focus();
  };

  const syncSelection = () => {
    renderMobile();
    document.querySelectorAll('.cal-event.mine, .cal-ghost').forEach((node) => node.remove());
    const active = editor.open ? readDraft() : { date: selectedDate, start: toMinutes(selectedTime), length: duration() };
    if (active.date && fits(active.date, active.start, active.length)) {
      document.querySelectorAll(`.cal-track[data-date="${active.date}"]`).forEach((track) => {
        const node = eventNode(active.length > STEP ? 'mine' : 'mine short', editor.open ? '待确定' : '已选择', `${timeValue(active.start)}–${timeValue(active.start + active.length)}`);
        node.dataset.date = active.date;
        node.dataset.time = timeValue(active.start);
        if (!editor.open) {
          node.tabIndex = 0;
          node.setAttribute('role', 'button');
          node.setAttribute('aria-label', `编辑 ${active.date} ${timeValue(active.start)}，${active.length} 分钟`);
          node.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openEditor(active.date, active.start, active.length);
            }
          });
        }
        place(node, active.start - VIEW_START, active.length);
        track.append(node);
      });
    }
    updateNow();
    updateSelectionLabel();
  };

  const updateTimeOptions = () => {
    const values = slotsForDate(selectedDate).map(timeValue);
    if (needsReselection) selectedTime = '';
    else if (!values.includes(selectedTime)) selectedTime = values[0] || '';
    timeInput.replaceChildren(...values.map((value) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = clockLabel(toMinutes(value));
      option.selected = value === selectedTime;
      return option;
    }));
    if (!values.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = '当日无可选时间';
      timeInput.append(option);
    }
    timeInput.value = selectedTime;
    syncSelection();
  };

  const selectSlot = (date, time, announce = true) => {
    if (!fits(date, toMinutes(time))) {
      showFeedback('该时段已预约或已过期，请选择其他时间。', 'error');
      return;
    }
    needsReselection = false;
    userChose = true;
    selectedDate = date;
    selectedTime = time;
    mobileDay = date;
    dateInput.value = date;
    updateTimeOptions();
    fallback.hidden = true;
    if (announce) showFeedback(`已选择 ${date} ${clockLabel(toMinutes(time))}–${timeValue(toMinutes(time) + duration())}，可在表单中调整。`, 'info', false);
  };

  const readDraft = () => ({ date: editorDate.value, start: toMinutes(editorStart.value), length: editorDuration.valueAsNumber });

  const validateEditor = () => {
    const { date, start, length } = readDraft();
    const validEnd = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(editorEnd.value);
    let message = '';
    if (!date || !bookableDay(date)) message = '请选择未来四周内的日期。';
    else if (!Number.isInteger(length) || length < 1 || length > VIEW_SPAN) message = '请填写有效的正整数分钟数。';
    else if (start + length > VIEW_END) message = '会议需在次日 01:00 前结束。';
    else if (!validEnd || toMinutes(editorEnd.value) !== start + length) message = '请填写有效的结束时间（HH:MM）。';
    else if (startAt(date, start) <= Date.now()) message = '开始时间已过去，请选择其他时间。';
    else if (!fits(date, start, length)) message = '该时间与已有安排冲突，请缩短时长或调整起止时间。';
    editorError.textContent = message;
    editorError.setAttribute('role', message ? 'alert' : 'status');
    editorSave.disabled = Boolean(message);
    syncSelection();
    return !message;
  };

  const openEditor = (date, start, length) => {
    editorDate.min = todayValue;
    editorDate.max = addDays(todayValue, BOOK_DAYS);
    editorDate.value = date;
    editorStart.replaceChildren(...Array.from({ length: VIEW_SPAN / STEP }, (_, index) => {
      const option = document.createElement('option');
      option.value = timeValue(VIEW_START + index * STEP);
      option.textContent = clockLabel(VIEW_START + index * STEP);
      return option;
    }));
    editorStart.value = timeValue(start);
    editorDuration.value = String(length);
    editorEnd.value = timeValue(start + length);
    editor.returnValue = '';
    if (!editor.open) editor.showModal();
    validateEditor();
    editorDuration.focus();
    editorDuration.select();
  };

  const pick = (date, minutes, length) => {
    if (!fits(date, minutes, 1)) {
      const reason = !bookableDay(date) || startAt(date, minutes) <= Date.now()
        ? '该时间已过去或超出可预约范围' : '该时间与已有安排冲突';
      showFeedback(`${reason}，请选择其他时间。`, 'error');
      return;
    }
    openEditor(date, minutes, length);
  };

  const dayHead = (value) => {
    const head = document.createElement('div');
    head.className = `cal-day-head${value === todayValue ? ' today' : ''}${bookableDay(value) ? '' : ' off'}`;
    head.dataset.date = value;
    const weekday = document.createElement('span');
    weekday.className = 'cal-dow';
    weekday.textContent = weekdayName(value);
    const number = document.createElement('span');
    number.className = 'cal-date';
    number.textContent = String(dayDate(value).getUTCDate());
    head.append(weekday, number);
    return head;
  };

  const renderWeek = (checkSelection = false) => {
    const priorDate = selectedDate;
    const priorTime = selectedTime;
    todayValue = chinaDate();
    weekOffset = Math.min(weekOffset, maxWeek());
    const dates = weekDates();
    const first = dayDate(dates[0]);
    const last = dayDate(dates[6]);
    const month = (date) => `${date.getUTCMonth() + 1}月`;
    const tail = month(first) === month(last) ? '' : `–${first.getUTCFullYear() === last.getUTCFullYear() ? '' : `${last.getUTCFullYear()}年`}${month(last)}`;
    weekLabel.textContent = `${first.getUTCFullYear()}年${month(first)}${tail} · 第${isoWeek(dates[0])}周`;
    previous.disabled = weekOffset === 0;
    next.disabled = weekOffset >= maxWeek();
    const head = document.createElement('div');
    head.className = 'cal-head';
    const zone = document.createElement('span');
    zone.className = 'cal-zone';
    zone.textContent = 'GMT+8';
    head.append(zone, ...dates.map(dayHead));
    calendar.replaceChildren(head, buildBody(dates));

    const availableDates = dates.filter((value) => slotsForDate(value).length);
    dateInput.replaceChildren(...availableDates.map((value) => {
      const option = document.createElement('option');
      const date = dayDate(value);
      option.value = value;
      option.textContent = `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 · ${weekdayName(value)}`;
      return option;
    }));
    if (!availableDates.includes(selectedDate)) {
      selectedDate = availableDates[0] || '';
      selectedTime = selectedDate ? timeValue(slotsForDate(selectedDate)[0]) : '';
    }
    dateInput.value = selectedDate;
    updateTimeOptions();
    if (checkSelection && userChose && priorTime && (priorDate !== selectedDate || priorTime !== selectedTime)) {
      needsReselection = true;
      selectedTime = '';
      timeInput.value = '';
      syncSelection();
      showFeedback('原选时间已预约或已过期，请重新选择日期和时间。', 'error');
    }
    if (editor.open) validateEditor();
  };

  previous.addEventListener('click', () => { if (weekOffset > 0) { weekOffset -= 1; renderWeek(); } });
  next.addEventListener('click', () => { if (weekOffset < maxWeek()) { weekOffset += 1; renderWeek(); } });
  todayButton.addEventListener('click', () => { weekOffset = 0; mobileDay = todayValue; renderWeek(); });
  dateInput.addEventListener('change', () => {
    const first = slotsForDate(dateInput.value)[0];
    if (first !== undefined) selectSlot(dateInput.value, timeValue(first), false);
  });
  timeInput.addEventListener('change', () => selectSlot(dateInput.value, timeInput.value, false));

  editTime.addEventListener('click', () => {
    const start = selectedTime ? toMinutes(selectedTime) : slotsForDate(selectedDate, 1)[0];
    if (start !== undefined) openEditor(selectedDate, start, duration());
  });
  const changeLength = () => {
    const length = editorDuration.valueAsNumber;
    editorEnd.value = Number.isInteger(length) && length > 0 && length <= VIEW_SPAN ? timeValue(toMinutes(editorStart.value) + length) : '';
    validateEditor();
  };
  editorDuration.addEventListener('input', changeLength);
  editorStart.addEventListener('change', changeLength);
  editorDate.addEventListener('input', validateEditor);
  editorEnd.addEventListener('input', () => {
    const length = toMinutes(editorEnd.value) - toMinutes(editorStart.value);
    editorDuration.value = Number.isFinite(length) ? String(length) : '';
    validateEditor();
  });
  ['#cal-editor-close', '#cal-editor-cancel'].forEach((selector) => document.querySelector(selector).addEventListener('click', () => editor.close()));
  editor.addEventListener('close', () => {
    suppressClick = false;
    if (editor.returnValue !== 'saved') syncSelection();
  });
  editor.addEventListener('click', (event) => {
    const box = editor.getBoundingClientRect();
    if (event.target === editor && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) editor.close();
  });
  editorForm.addEventListener('submit', (event) => {
    event.preventDefault();
    todayValue = chinaDate();
    if (!validateEditor()) return;
    const { date, start, length } = readDraft();
    durationInput.value = String(length);
    selectedDate = date;
    selectedTime = timeValue(start);
    needsReselection = false;
    mobileDay = date;
    weekOffset = Math.floor(((dayDate(date) - dayDate(todayValue)) / 86400000 + weekdayIndex(todayValue)) / 7);
    editor.close('saved');
    renderWeek();
    selectSlot(date, timeValue(start));
  });

  const copyText = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const field = document.createElement('textarea');
      field.value = text;
      field.style.cssText = 'position:fixed;opacity:0';
      document.body.append(field);
      field.select();
      const copied = typeof document.execCommand === 'function' && document.execCommand('copy');
      field.remove();
      return copied;
    } catch { return false; }
  };

  // 自动发信走预约接口：同源部署直接相对路径；GitHub Pages 等纯静态托管通过 remote 跨域直连同一后端
  const staticHosts = Array.isArray(data.meeting?.staticHosts) ? data.meeting.staticHosts : ['.github.io'];
  const isStaticHost = staticHosts.some((suffix) => location.hostname === suffix.replace(/^\./, '') || location.hostname.endsWith(suffix));
  const remoteBase = isStaticHost && typeof data.meeting?.remote === 'string' && data.meeting.remote.trim() ? new URL(data.meeting.remote, document.baseURI) : null;
  const allowedOrigins = new Set([location.origin, ...(Array.isArray(data.meeting?.allowedOrigins) ? data.meeting.allowedOrigins : [])]);
  const apiEndpoint = (path) => {
    const url = remoteBase ? new URL(path, remoteBase) : new URL(path, document.baseURI);
    if (!allowedOrigins.has(url.origin)) throw new Error('Invalid endpoint');
    return url;
  };
  const apiFetch = (url, options = {}) => (remoteBase
    ? fetch(url, { ...options, mode: 'cors', credentials: 'omit' })
    : fetch(url, { ...options, credentials: 'same-origin' }));
  let automatic = data.meeting?.mode === 'automatic' && (!isStaticHost || Boolean(remoteBase));
  const copyButton = document.querySelector('#meeting-copy');
  let lastPayload = '';
  let requestId = '';
  let sentPayload = '';
  let feedbackTimer;
  const showFeedback = (message, state = 'info', announce = true) => {
    status.textContent = message;
    status.dataset.state = state;
    status.classList.toggle('is-success', state === 'success');
    status.setAttribute('role', state === 'error' ? 'alert' : 'status');
    if (!announce) return;
    const toast = document.querySelector('#toast');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('is-visible');
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => toast.classList.remove('is-visible'), 6500);
    }
  };

  let refreshing = false;
  // the mirror reaches the API over CORS; if that link is down, fall back to the mail draft instead of an error
  const degradeToDraft = (message) => {
    automatic = false;
    scheduleLoaded = false;
    busy = [];
    renderWeek(true);
    submit.textContent = data.email ? '生成邮件草稿 ↗' : '复制邀请 ↗';
    submit.disabled = false;
    copyButton.disabled = false;
    document.querySelector('#cal-updated').textContent = '北京时间 · 意向时间';
    showFeedback(message, 'info', false);
  };
  const refreshAvailability = async () => {
    if (!automatic || refreshing || submitting) return;
    refreshing = true;
    const updated = document.querySelector('#cal-updated');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const endpoint = apiEndpoint(data.meeting.availability || `${data.meeting.endpoint}/availability`);
      const response = await apiFetch(endpoint, { cache: 'no-store', signal: controller.signal });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Availability unavailable');
      const result = await response.json();
      if (result?.ok !== true || result.timezone !== 'Asia/Shanghai' || !Array.isArray(result.busy)) throw new Error('Invalid availability response');
      const intervals = result.busy.map((interval) => {
        if (typeof interval?.start !== 'string' || typeof interval?.end !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(interval.start) || !/(Z|[+-]\d{2}:\d{2})$/.test(interval.end)) throw new Error('Invalid interval');
        const start = Date.parse(interval.start);
        const end = Date.parse(interval.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error('Invalid interval');
        return { start, end };
      });
      const initial = !scheduleLoaded;
      busy = intervals;
      scheduleLoaded = true;
      if (drag) pendingRender = true;
      else renderWeek(true);
      const synced = typeof result.calendarSyncedAt === 'string' ? Date.parse(result.calendarSyncedAt) : NaN;
      updated.textContent = Number.isFinite(synced) ? `北京时间 · 已同步飞书日程（${chinaTime(synced)}）` : '北京时间 · 已同步确认会议';
      if (initial && selectedTime) showFeedback('预约功能已就绪，确认会议已同步；填写信息后可发送邀请。', 'info', false);
    } catch {
      scheduleLoaded = false;
      if (remoteBase) {
        degradeToDraft('预约功能已就绪，可生成邮件草稿或复制邀请。');
        return;
      }
      updated.textContent = '占用状态读取失败，请刷新日历';
      showFeedback('无法读取已预约时间，发送暂不可用；请刷新日历或复制邀请后联系我。', 'error', false);
    } finally {
      clearTimeout(timeout);
      refreshing = false;
      submit.disabled = automatic ? (submitting || !scheduleLoaded) : false;
    }
  };

  const handleMeeting = async (copyOnly = false) => {
    if (submitting) return;
    if (automatic && !copyOnly && !scheduleLoaded) {
      showFeedback('占用状态尚未加载，请刷新日历后再发送。', 'error');
      return;
    }
    status.classList.remove('is-success');
    fallback.hidden = true;
    if (!form.checkValidity() || !dateInput.value || !timeInput.value) {
      showFeedback('请填写姓名、有效邮箱，并选择日期和时间。', 'error');
      form.reportValidity();
      return;
    }
    if (!fits(dateInput.value, toMinutes(timeInput.value))) {
      showFeedback('该时间已预约或已过期，请重新选择。', 'error');
      renderWeek(true);
      return;
    }
    const slotMinutes = toMinutes(timeInput.value);
    const fields = {
      name: $('#meeting-name').value.trim(),
      email: $('#meeting-email').value.trim(),
      topic: $('#meeting-topic').value.trim() || '交流讨论',
      timezone: 'Asia/Shanghai',
      date: slotMinutes >= 1440 ? addDays(dateInput.value, 1) : dateInput.value,
      time: timeInput.value,
      duration: $('#meeting-duration').value,
      website: $('#meeting-website')?.value || '',
    };
    const payload = JSON.stringify(fields);
    if (automatic && !copyOnly && payload === sentPayload) {
      showFeedback('该邀请已发送，请等待回复，不必重复提交。', 'success');
      return;
    }
    const subject = `交流邀请：${fields.topic} — ${fields.name}`;
    const body = [
      '宏博，你好！', '',
      `我是 ${fields.name}（${fields.email}）。`,
      `希望与你交流：${fields.topic}`,
      `意向时间：${fields.date} ${fields.time}`,
      `时长：${fields.duration} 分钟`,
      `时区：${fields.timezone}`,
      '', '以上为意向时间，烦请确认是否方便。谢谢！',
    ].filter(Boolean).join('\n');
    submitting = true;
    submit.disabled = true;
    copyButton.disabled = true;
    const idleLabel = submit.textContent;
    try {
      if (automatic && !copyOnly) {
        const endpoint = apiEndpoint(data.meeting.endpoint);
        if (typeof window.crypto?.randomUUID !== 'function' || typeof window.fetch !== 'function' || typeof window.AbortController !== 'function') {
          throw new Error('当前浏览器不支持安全提交，请升级浏览器，或复制邀请后邮件联系我。');
        }
        if (payload !== lastPayload) {
          requestId = crypto.randomUUID();
          lastPayload = payload;
        }
        submit.textContent = '正在发送…';
        showFeedback('正在发送预约邮件，请稍候。', 'pending');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 45000);
        let response;
        let result;
        try {
          response = await apiFetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...fields, requestId }),
            signal: controller.signal,
          });
          if (!response.headers.get('content-type')?.includes('application/json')) {
            throw new Error([404, 405].includes(response.status) ? '当前预览地址未接入发信接口，请在 https://viatumlab.com/hongbo-jin/ 提交。' : '服务返回异常，发送结果未确认，请复制邀请后联系我。');
          }
          try { result = await response.json(); }
          catch { throw new Error('服务返回异常，发送结果未确认，请复制邀请后联系我。'); }
        } finally { clearTimeout(timeout); }
        if (!response.ok || result?.ok !== true || result?.status !== 'sent') {
          throw new Error(result?.message || '发送未确认，请复制邀请后联系我。');
        }
        sentPayload = payload;
        showFeedback(`预约邮件已提交至邮件服务器，请等待回复确认；时间尚未锁定。请求编号：${requestId}`, 'success');
      } else if (!copyOnly && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email || '')) {
        showFeedback('邮件草稿已生成，请在邮件应用中确认并发送。', 'success');
        window.location.href = `mailto:${data.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      } else {
        const invitation = `${subject}\n\n${body}`;
        const copied = await copyText(invitation);
        showFeedback(copied ? '邀请内容已复制；此操作不会发送邮件，可粘贴后联系我。' : '自动复制失败，请手动复制下方邀请内容。', copied ? 'success' : 'error');
        if (!copied) {
          fallbackText.value = invitation;
          fallback.hidden = false;
          fallbackText.focus();
          fallbackText.select();
        }
      }
    } catch (error) {
      const message = error.name === 'AbortError'
        ? '请求超时，发送结果未确认，请勿重复提交，可复制邀请后联系我确认。'
        : error instanceof TypeError
          ? '网络连接或浏览器异常，发送结果未确认，请复制邀请后联系我确认。'
          : error.message || '发送未确认，请复制邀请后联系我。';
      showFeedback(message, 'error');
    } finally {
      submitting = false;
      submit.disabled = automatic && !scheduleLoaded;
      copyButton.disabled = false;
      submit.textContent = idleLabel;
    }
  };
  form.addEventListener('submit', (event) => { event.preventDefault(); handleMeeting(); });
  copyButton.addEventListener('click', () => handleMeeting(true));
  renderWeek();
  setInterval(updateNow, 60000);
  copyButton.disabled = false;
  if (!window.HOMEPAGE_DATA) {
    submit.textContent = '发信配置未加载';
    showFeedback('发信配置未加载，请刷新页面；也可复制邀请后邮件联系我。', 'error', false);
    return;
  }
  submit.textContent = automatic ? '发送预约邮件 ↗' : data.email ? '生成邮件草稿 ↗' : '复制邀请 ↗';
  submit.disabled = automatic;
  if (automatic) {
    showFeedback('正在同步已确认会议，请稍候。', 'pending', false);
    refreshAvailability();
    document.querySelector('#cal-refresh').addEventListener('click', refreshAvailability);
    window.addEventListener('focus', refreshAvailability);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAvailability(); });
    setInterval(() => { if (!document.hidden) refreshAvailability(); }, 30000);
  } else {
    document.querySelector('#cal-updated').textContent = '北京时间 · 意向时间';
    showFeedback('预约功能已就绪，可生成邮件草稿或复制邀请。', 'info', false);
  }
})();
