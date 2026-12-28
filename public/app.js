const STORAGE_NAME_KEY = 'everbiu_bg_player_name';

let appState = null;
let latestWhatsappText = '';
let currentFilter = 'all';

const nameInput = document.getElementById('playerNameInput');
const setupBanner = document.getElementById('setupBanner');
const toastEl = document.getElementById('toast');

nameInput.value = localStorage.getItem(STORAGE_NAME_KEY) || '';
nameInput.addEventListener('input', () => {
  localStorage.setItem(STORAGE_NAME_KEY, nameInput.value.trim());
  if (appState) renderSessions();
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
});

document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.add('hidden');
  });
});

function requirePlayerName() {
  const name = nameInput.value.trim();
  if (!name) {
    showToast('请先在上方输入你的群组昵称！');
    nameInput.focus();
    return null;
  }
  return name;
}

async function apiRequest(path, method = 'GET', body = null) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({ ok: false, error: '返回格式异常' }));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

function applyPayload(payload) {
  appState = payload.state;
  latestWhatsappText = payload.whatsappText || '';
  setupBanner.classList.add('hidden');
  document.getElementById('groupNameHeading').textContent = appState.groupName;
  renderSessions();
  renderVenue();
  renderShare();
}

async function fetchState(silent = false) {
  try {
    const data = await apiRequest('/api/state');
    applyPayload(data);
    if (!silent) showToast('已同步最新名单');
  } catch (err) {
    setupBanner.textContent = `⚠️ ${err.message}`;
    setupBanner.classList.remove('hidden');
    document.getElementById('sessionsGrid').innerHTML =
      '<div class="empty-state">暂时无法加载数据，请查看上方提示。</div>';
  }
}

function renderSessions() {
  if (!appState) return;
  const me = nameInput.value.trim().toLowerCase();
  const sessions = appState.sessions || [];
  const openCount = sessions.filter((s) => s.players.length < s.maxPlayers).length;
  const myCount = me
    ? sessions.filter((s) => s.players.some((p) => p.name.toLowerCase() === me)).length
    : 0;

  document.getElementById('statsSummary').innerHTML = `
    <span class="stat-pill">共 <strong>${sessions.length}</strong> 个开局日</span>
    <span class="stat-pill open">${openCount} 个尚有空位</span>
    ${me ? `<span class="stat-pill mine">你已报 ${myCount} 局</span>` : ''}
  `;

  const filtered = sessions.filter((s) => {
    const isFull = s.players.length >= s.maxPlayers;
    if (currentFilter === 'open') return !isFull;
    if (currentFilter === 'full') return isFull;
    return true;
  });

  const grid = document.getElementById('sessionsGrid');
  if (!filtered.length) {
    grid.innerHTML =
      '<div class="empty-state">暂无符合筛选条件的开局，点右上角「＋ 开新局」发起一局吧！</div>';
    return;
  }

  grid.innerHTML = filtered
    .map((s) => {
      const count = s.players.length;
      const remaining = Math.max(0, s.maxPlayers - count);
      const isFull = remaining === 0;
      const pct = Math.min(100, Math.round((count / s.maxPlayers) * 100));
      const myEntry = me && s.players.find((p) => p.name.toLowerCase() === me);

      let slotsHtml = '';
      for (let i = 0; i < s.maxPlayers; i++) {
        const p = s.players[i];
        if (p) {
          const isMe = me && p.name.toLowerCase() === me;
          slotsHtml += `
            <div class="slot-row ${isMe ? 'is-me' : ''}">
              <div class="slot-left">
                <span class="slot-index">${i + 1}.</span>
                <span class="slot-name">${escapeHtml(p.name)}</span>
                ${isMe ? '<span class="slot-me-tag">（你）</span>' : ''}
              </div>
              ${p.note ? `<span class="slot-note">${escapeHtml(p.note)}</span>` : ''}
            </div>
          `;
        } else {
          slotsHtml += `
            <div class="slot-row is-empty">
              <div class="slot-left">
                <span class="slot-index">${i + 1}.</span>
                <span>空位待加入</span>
              </div>
            </div>
          `;
        }
      }

      const actionsHtml = myEntry
        ? `
          <button type="button" class="btn btn-ghost" data-action="edit" data-date="${s.dateKey}">✏️ 备注</button>
          <button type="button" class="btn btn-ghost" data-action="switch" data-date="${s.dateKey}">🔄 转场</button>
          <button type="button" class="btn btn-danger btn-compact" data-action="leave" data-date="${s.dateKey}">退出</button>
        `
        : isFull
        ? `<button type="button" class="btn btn-ghost" disabled>名额已满 (${count}/${s.maxPlayers})</button>`
        : `<button type="button" class="btn btn-primary" data-action="join" data-date="${s.dateKey}">＋ 加入 ${s.dateKey} 这局</button>`;

      return `
        <article class="session-card">
          <div>
            <div class="session-head">
              <div>
                <div class="session-date-row">
                  <h2 class="session-date">${escapeHtml(s.dateKey)} (${escapeHtml(s.weekday)})</h2>
                  <span class="status-badge ${isFull ? 'full' : 'open'}">
                    ${isFull ? '✅ 已成团' : `缺 ${remaining} 人`}
                  </span>
                </div>
                <p class="session-title">${escapeHtml(s.title)}</p>
              </div>
              <button type="button" class="icon-delete" title="删除此日开局" data-action="delete" data-date="${s.dateKey}">🗑️</button>
            </div>

            <div class="progress-wrap">
              <div class="progress-meta">
                <span>报名进度</span>
                <strong>${count} / ${s.maxPlayers}</strong>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${isFull ? 'full' : ''}" style="width: ${pct}%"></div>
              </div>
            </div>

            <div class="slots-list">${slotsHtml}</div>
          </div>

          <div class="card-actions">${actionsHtml}</div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleSessionAction(btn.dataset.action, btn.dataset.date));
  });
}

function renderVenue() {
  if (!appState) return;
  const v = appState.venueInfo;
  const rulesHtml = (v.rules || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('');

  document.getElementById('venueReadView').innerHTML = `
    <div class="venue-item">
      <div class="venue-item-label">🏠 场地地点 / 交通指引</div>
      <div class="venue-item-value">${escapeHtml(v.location)}</div>
    </div>
    <div class="venue-item">
      <div class="venue-item-label">💰 收费参考</div>
      <div class="venue-item-value">${escapeHtml(v.fee)}</div>
    </div>
    <div class="venue-item">
      <div class="venue-item-label">🕒 常见开局时间</div>
      <div class="venue-item-value">${escapeHtml(v.hours)}</div>
    </div>
    <div class="venue-item">
      <div class="venue-item-label">📋 约局规则</div>
      <ol class="venue-rules-list">${rulesHtml}</ol>
    </div>
  `;

  document.getElementById('venueGroupNameInput').value = appState.groupName;
  document.getElementById('venueLocationInput').value = v.location;
  document.getElementById('venueFeeInput').value = v.fee;
  document.getElementById('venueHoursInput').value = v.hours;
  document.getElementById('venueRulesInput').value = (v.rules || []).join('\n');
}

function renderShare() {
  document.getElementById('whatsappPreview').textContent = latestWhatsappText;
  document.getElementById('openWhatsappLink').href =
    `https://wa.me/?text=${encodeURIComponent(latestWhatsappText)}`;
}

async function handleSessionAction(action, dateKey) {
  const session = appState.sessions.find((s) => s.dateKey === dateKey);
  if (!session) return;

  if (action === 'join' || action === 'edit') {
    const playerName = requirePlayerName();
    if (!playerName) return;
    const existing = session.players.find(
      (p) => p.name.toLowerCase() === playerName.toLowerCase()
    );
    document.getElementById('joinDateHidden').value = dateKey;
    document.getElementById('joinModalTitle').textContent =
      action === 'edit'
        ? `✏️ 更新 ${dateKey} (${session.weekday}) 备注`
        : `✋ 加入 ${dateKey} (${session.weekday})`;
    document.getElementById('joinPlayerDisplay').textContent = playerName;
    document.getElementById('joinNoteInput').value = existing ? existing.note : '';
    openModal('joinModal');
    document.getElementById('joinNoteInput').focus();
    return;
  }

  if (action === 'leave') {
    const playerName = requirePlayerName();
    if (!playerName) return;
    if (!confirm(`确定要把「${playerName}」从 ${dateKey} (${session.weekday}) 移出名单吗？`)) return;
    try {
      const data = await apiRequest('/api/sessions/leave', 'POST', { rawDate: dateKey, playerName });
      applyPayload(data);
      showToast(`已退出 ${dateKey}`);
    } catch (err) {
      showToast(err.message);
    }
    return;
  }

  if (action === 'switch') {
    const playerName = requirePlayerName();
    if (!playerName) return;
    const targets = appState.sessions.filter(
      (s) =>
        s.dateKey !== dateKey &&
        s.players.length < s.maxPlayers &&
        !s.players.some((p) => p.name.toLowerCase() === playerName.toLowerCase())
    );
    if (!targets.length) {
      showToast('目前没有其他有空位且你尚未报名的日期可转场');
      return;
    }
    document.getElementById('switchFromHidden').value = dateKey;
    document.getElementById('switchDesc').textContent =
      `将「${playerName}」由 ${dateKey} (${session.weekday}) 转场到：`;
    document.getElementById('switchTargetSelect').innerHTML = targets
      .map(
        (t) =>
          `<option value="${escapeHtml(t.dateKey)}">${escapeHtml(t.dateKey)} (${escapeHtml(t.weekday)}) — ${t.players.length}/${t.maxPlayers} 人｜${escapeHtml(t.title)}</option>`
      )
      .join('');
    document.getElementById('switchNoteInput').value = '';
    openModal('switchModal');
    return;
  }

  if (action === 'delete') {
    if (!confirm(`确定要删除 ${dateKey} (${session.weekday}) 这一整场开局吗？`)) return;
    try {
      const data = await apiRequest('/api/sessions', 'DELETE', { rawDate: dateKey });
      applyPayload(data);
      showToast(`已删除 ${dateKey} 开局`);
    } catch (err) {
      showToast(err.message);
    }
  }
}

// Tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.getElementById('tabSessions').classList.toggle('hidden', target !== 'sessions');
    document.getElementById('tabVenue').classList.toggle('hidden', target !== 'venue');
    document.getElementById('tabShare').classList.toggle('hidden', target !== 'share');
  });
});

// Filters
document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentFilter = btn.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderSessions();
  });
});

// Refresh
document.getElementById('refreshBtn').addEventListener('click', () => fetchState(false));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') fetchState(true);
});

// Join / Note Form
document.querySelectorAll('[data-note-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('joinNoteInput').value = btn.dataset.notePreset;
  });
});

document.getElementById('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const playerName = requirePlayerName();
  if (!playerName) return;
  const rawDate = document.getElementById('joinDateHidden').value;
  const note = document.getElementById('joinNoteInput').value.trim();

  try {
    const data = await apiRequest('/api/sessions/join', 'POST', { rawDate, playerName, note });
    closeModal('joinModal');
    applyPayload(data);
    if (data.becameFull) {
      showToast(`🎉 ${rawDate} 满人成团啦！`);
    } else {
      showToast(data.updatedNote ? '已更新备注！' : `已成功加入 ${rawDate}！`);
    }
  } catch (err) {
    showToast(err.message);
  }
});

// Switch Form
document.getElementById('switchForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const playerName = requirePlayerName();
  if (!playerName) return;
  const fromDate = document.getElementById('switchFromHidden').value;
  const toDate = document.getElementById('switchTargetSelect').value;
  const note = document.getElementById('switchNoteInput').value.trim();

  try {
    const data = await apiRequest('/api/sessions/switch', 'POST', {
      fromDate,
      toDate,
      playerName,
      note: note || null,
    });
    closeModal('switchModal');
    applyPayload(data);
    showToast(data.becameFull ? `🎉 已转场到 ${toDate}，满人成团！` : `已转场到 ${toDate}！`);
  } catch (err) {
    showToast(err.message);
  }
});

// Create Session
document.getElementById('openCreateBtn').addEventListener('click', () => {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  document.getElementById('createDateInput').value = `${yyyy}-${mm}-${dd}`;
  document.getElementById('createMaxInput').value = '4';
  document.getElementById('createTitleInput').value = '';
  document.getElementById('createHostNoteInput').value = '';
  openModal('createModal');
});

document.getElementById('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const host = requirePlayerName();
  if (!host) return;
  const rawDate = document.getElementById('createDateInput').value;
  const maxPlayers = Number(document.getElementById('createMaxInput').value) || 4;
  const title = document.getElementById('createTitleInput').value.trim();
  const hostNote = document.getElementById('createHostNoteInput').value.trim();

  try {
    const data = await apiRequest('/api/sessions', 'POST', {
      rawDate,
      maxPlayers,
      title,
      host,
      hostNote,
    });
    closeModal('createModal');
    applyPayload(data);
    showToast('新开局已建立！');
  } catch (err) {
    showToast(err.message);
  }
});

// Venue Edit
const venueReadView = document.getElementById('venueReadView');
const venueEditForm = document.getElementById('venueEditForm');

document.getElementById('toggleEditVenueBtn').addEventListener('click', () => {
  const editing = !venueEditForm.classList.contains('hidden');
  venueEditForm.classList.toggle('hidden', editing);
  venueReadView.classList.toggle('hidden', !editing);
});

document.getElementById('cancelEditVenueBtn').addEventListener('click', () => {
  venueEditForm.classList.add('hidden');
  venueReadView.classList.remove('hidden');
});

venueEditForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    groupName: document.getElementById('venueGroupNameInput').value.trim(),
    location: document.getElementById('venueLocationInput').value.trim(),
    fee: document.getElementById('venueFeeInput').value.trim(),
    hours: document.getElementById('venueHoursInput').value.trim(),
    rules: document
      .getElementById('venueRulesInput')
      .value.split('\n')
      .map((r) => r.trim())
      .filter(Boolean),
  };

  try {
    const data = await apiRequest('/api/venue', 'PUT', payload);
    applyPayload(data);
    venueEditForm.classList.add('hidden');
    venueReadView.classList.remove('hidden');
    showToast('已更新场地与群规！');
  } catch (err) {
    showToast(err.message);
  }
});

// Copy WhatsApp text
document.getElementById('copyWhatsappBtn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(latestWhatsappText);
    showToast('已复制 WhatsApp 名单到剪贴板！');
  } catch {
    showToast('请长按下方文字手动复制');
  }
});

// Initial load
fetchState(true);
