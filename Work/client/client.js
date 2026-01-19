const API_BASE = 'http://localhost:3000/api';

async function fetchJSON(url, opts = {}) {
  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok) throw data;
  return data;
}

function notify(msg, isError = false) {
  const div = document.getElementById('notification');
  div.textContent = msg;
  div.style.padding = '10px';
  div.style.background = isError ? 'rgba(255,80,80,0.95)' : 'rgba(100,200,100,0.95)';
  setTimeout(() => { div.textContent = ''; div.style.padding = ''; div.style.background = ''; }, 4000);
}

async function loadAndRender() {
  try {
    const [specs, mentors, teams] = await Promise.all([
      fetchJSON(`${API_BASE}/specializations`),
      fetchJSON(`${API_BASE}/mentors`),
      fetchJSON(`${API_BASE}/teams`)
    ]);
    renderSpecializations(specs);
    renderMentors(mentors);
    renderTeams(teams, mentors);
    populateMentorSelect(mentors);
  } catch (e) {
    console.error(e);
    notify(e.message || 'Ошибка при загрузке данных', true);
  }
}

function renderSpecializations(specs) {
  const mentorSpec = document.getElementById('mentor-spec');
  const teamSpec = document.getElementById('team-spec');
  [mentorSpec, teamSpec].forEach(sel => {
    sel.innerHTML = '';
    specs.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      sel.appendChild(opt);
    });
  });
}

function renderMentors(mentors) {
  const container = document.getElementById('mentors-list');
  container.innerHTML = '';
  mentors.forEach(m => {
    const box = document.createElement('div');
    box.className = 'tasklist';
    box.style.marginBottom = '12px';
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-weight:600">${m.fullname} <span style="font-weight:400;color:#555">(${m.id})</span></div>
          <div style="color:#333">${m.specialization}</div>
        </div>
        <div style="text-align:right">
          <div>Команд: ${m.teamsCount}</div>
          <button data-id="${m.id}" class="edit-mentor" type="button">✏️</button>
          <button data-id="${m.id}" class="delete-mentor" type="button">🗑️</button>
        </div>
      </div>
    `;
    container.appendChild(box);
  });

  document.querySelectorAll('.edit-mentor').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.id;
      const fullname = prompt('Новое ФИО (оставьте пустым, чтобы не менять):');
      const spec = prompt('Новая специализация (точно как в списке) или пусто:');
      if (fullname === null && spec === null) return;
      try {
        await fetchJSON(`${API_BASE}/mentors/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullname: fullname || undefined, specialization: spec || undefined })
        });
        notify('Наставник обновлён');
        loadAndRender();
      } catch (err) {
        console.error(err);
        notify(err.message || 'Ошибка', true);
      }
    });
  });

  document.querySelectorAll('.delete-mentor').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.id;
      if (!confirm('Удалить наставника? (если у него есть команды - удаление запрещено)')) return;
      try {
        await fetchJSON(`${API_BASE}/mentors/${id}`, { method: 'DELETE' });
        notify('Наставник удалён');
        loadAndRender();
      } catch (err) {
        console.error(err);
        notify(err.message || 'Ошибка', true);
      }
    });
  });
}

function renderTeams(teams, mentors) {
  const container = document.getElementById('teams-list');
  container.innerHTML = '';
  teams.forEach(t => {
    const box = document.createElement('div');
    box.className = 'tasklist';
    box.style.marginBottom = '12px';
    const mentorName = t.mentorId ? (mentors.find(m => m.id === t.mentorId) || {}).fullname || t.mentorId : '-';
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-weight:600">${t.projectName} <span style="font-weight:400;color:#555">(${t.id})</span></div>
          <div style="color:#333">${t.specialization} - Наставник: ${mentorName}</div>
          <div style="margin-top:6px"><small>Члены: ${t.members.join(', ')}</small></div>
        </div>
        <div style="text-align:right">
          <button data-id="${t.id}" class="edit-team" type="button">✏️</button>
          <button data-id="${t.id}" class="delete-team" type="button">🗑️</button>
          <div style="margin-top:6px">
            <select data-team="${t.id}" class="transfer-select"></select>
            <button data-team="${t.id}" class="transfer-btn" type="button">Перевести</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(box);
  });

  document.querySelectorAll('.transfer-select').forEach(select => {
    const teamId = select.dataset.team;
    const team = teams.find(t => t.id === teamId);
    select.innerHTML = '<option value="">-- выбрать наставника --</option>';
    mentors.filter(m => m.specialization === team.specialization).forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.fullname} (${m.id}) - ${m.teamsCount} команд`;
      select.appendChild(opt);
    });
  });

  document.querySelectorAll('.edit-team').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.id;
      const name = prompt('Новое название проекта (оставьте пустым, чтобы не менять):');
      const members = prompt('Члены (через запятую) или пусто:');
      try {
        await fetchJSON(`${API_BASE}/teams/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectName: name || undefined,
            members: members ? members.split(',').map(s => s.trim()).filter(Boolean) : undefined
          })
        });
        notify('Команда обновлена');
        loadAndRender();
      } catch (err) {
        console.error(err);
        notify(err.message || 'Ошибка', true);
      }
    });
  });

  document.querySelectorAll('.delete-team').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.id;
      if (!confirm('Удалить команду?')) return;
      try {
        await fetchJSON(`${API_BASE}/teams/${id}`, { method: 'DELETE' });
        notify('Команда удалена');
        loadAndRender();
      } catch (err) {
        console.error(err);
        notify(err.message || 'Ошибка', true);
      }
    });
  });

  document.querySelectorAll('.transfer-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const teamId = e.currentTarget.dataset.team;
      const sel = document.querySelector(`select[data-team="${teamId}"]`);
      const newMentorId = sel.value;
      if (!newMentorId) { notify('Выберите наставника', true); return; }
      try {
        await fetchJSON(`${API_BASE}/teams/${teamId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mentorId: newMentorId })
        });
        notify('Команда переведена');
        loadAndRender();
      } catch (err) {
        console.error(err);
        notify(err.message || 'Ошибка', true);
      }
    });
  });
}

function populateMentorSelect(mentors) {
  const sel = document.getElementById('team-mentor');
  sel.innerHTML = '<option value="">Без наставника</option>';
  mentors.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = `${m.fullname} (${m.id}) - ${m.specialization}`;
    sel.appendChild(opt);
  });
}

document.getElementById('mentor-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('mentor-id').value.trim();
  const fullname = document.getElementById('mentor-fullname').value.trim();
  const spec = document.getElementById('mentor-spec').value;
  try {
    await fetchJSON(`${API_BASE}/mentors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, fullname, specialization: spec })
    });
    notify('Наставник добавлен');
    e.target.reset();
    loadAndRender();
  } catch (err) {
    console.error(err);
    notify(err.message || 'Ошибка', true);
  }
});

document.getElementById('team-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('team-id').value.trim();
  const name = document.getElementById('team-name').value.trim();
  const spec = document.getElementById('team-spec').value;
  const members = document.getElementById('team-members').value.split(',').map(s => s.trim()).filter(Boolean);
  const mentorId = document.getElementById('team-mentor').value || null;
  try {
    await fetchJSON(`${API_BASE}/teams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, projectName: name, specialization: spec, members, mentorId })
    });
    notify('Команда добавлена');
    e.target.reset();
    loadAndRender();
  } catch (err) {
    console.error(err);
    notify(err.message || 'Ошибка', true);
  }
});

// Initial load
loadAndRender();
