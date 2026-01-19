const express = require('express');
const bodyParser = require('body-parser');
const Database = require('better-sqlite3');
const cors = require('cors');

const db = new Database('./database.db');
const app = express();
app.use(cors());
app.use(bodyParser.json());

// Teams limit for mentors (N)
const MAX_TEAMS_PER_MENTOR = 5; 

// Utils
function specializationExists(name) {
  return !!db.prepare('SELECT 1 FROM specializations WHERE name = ?').get(name);
}

// Specializations 
app.get('/api/specializations', (req, res) => {
  const rows = db.prepare('SELECT name FROM specializations').all();
  res.json(rows.map(r => r.name));
});

// Mentors CRUD 
app.get('/api/mentors', (req, res) => {
  const rows = db.prepare('SELECT id, fullname, specialization FROM mentors').all();
  const mentors = rows.map(m => {
    const cnt = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE mentorId = ?').get(m.id).c;
    return { ...m, teamsCount: cnt };
  });
  res.json(mentors);
});

app.get('/api/mentors/:id', (req, res) => {
  const m = db.prepare('SELECT id, fullname, specialization FROM mentors WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'NotFound', message: 'Mentor not found' });
  m.teamsCount = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE mentorId = ?').get(m.id).c;
  res.json(m);
});

app.post('/api/mentors', (req, res) => {
  const { id, fullname, specialization } = req.body;
  if (!id || !fullname || !specialization) return res.status(400).json({ error: 'ValidationError', message: 'id, fullname, specialization required' });
  if (!specializationExists(specialization)) return res.status(400).json({ error: 'ValidationError', message: 'Unknown specialization' });
  try {
    db.prepare('INSERT INTO mentors (id, fullname, specialization) VALUES (?, ?, ?)').run(id, fullname, specialization);
    res.status(201).json({ id, fullname, specialization });
  } catch (e) {
    return res.status(400).json({ error: 'DBError', message: e.message });
  }
});

app.put('/api/mentors/:id', (req, res) => {
  const id = req.params.id;
  const { fullname, specialization } = req.body;
  const m = db.prepare('SELECT * FROM mentors WHERE id = ?').get(id);
  if (!m) return res.status(404).json({ error: 'NotFound', message: 'Mentor not found' });
  if (specialization && !specializationExists(specialization)) return res.status(400).json({ error: 'ValidationError', message: 'Unknown specialization' });

  if (specialization && specialization !== m.specialization) {
    const conflicting = db.prepare('SELECT id FROM teams WHERE mentorId = ? AND specialization != ?').all(id, specialization);
    if (conflicting.length > 0) {
      return res.status(400).json({ error: 'ValidationError', message: 'Cannot change specialization: mentor has teams with different specialization' });
    }
  }

  db.prepare('UPDATE mentors SET fullname = COALESCE(?, fullname), specialization = COALESCE(?, specialization) WHERE id = ?')
    .run(fullname, specialization, id);
  const updated = db.prepare('SELECT id, fullname, specialization FROM mentors WHERE id = ?').get(id);
  updated.teamsCount = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE mentorId = ?').get(id).c;
  res.json(updated);
});

app.delete('/api/mentors/:id', (req, res) => {
  const id = req.params.id;
  const cnt = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE mentorId = ?').get(id).c;
  if (cnt > 0) return res.status(400).json({ error: 'ValidationError', message: 'Cannot delete mentor: he has assigned teams' });
  const info = db.prepare('DELETE FROM mentors WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'NotFound', message: 'Mentor not found' });
  res.json({ success: true });
});

// Teams CRUD
app.get('/api/teams', (req, res) => {
  const rows = db.prepare('SELECT id, projectName, specialization, members, mentorId FROM teams').all();
  const parsed = rows.map(r => ({ ...r, members: JSON.parse(r.members) }));
  res.json(parsed);
});

app.get('/api/teams/:id', (req, res) => {
  const r = db.prepare('SELECT id, projectName, specialization, members, mentorId FROM teams WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'NotFound', message: 'Team not found' });
  r.members = JSON.parse(r.members);
  res.json(r);
});

app.post('/api/teams', (req, res) => {
  const { id, projectName, specialization, members = [], mentorId = null } = req.body;
  if (!id || !projectName || !specialization) return res.status(400).json({ error: 'ValidationError', message: 'id, projectName, specialization required' });
  if (!specializationExists(specialization)) return res.status(400).json({ error: 'ValidationError', message: 'Unknown specialization' });

  if (mentorId) {
    const mentor = db.prepare('SELECT * FROM mentors WHERE id = ?').get(mentorId);
    if (!mentor) return res.status(400).json({ error: 'ValidationError', message: 'mentor not found' });
    if (mentor.specialization !== specialization) return res.status(400).json({ error: 'ValidationError', message: 'Team specialization does not match mentor specialization' });
    const cnt = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE mentorId = ?').get(mentorId).c;
    if (cnt >= MAX_TEAMS_PER_MENTOR) return res.status(400).json({ error: 'ValidationError', message: 'Mentor team limit exceeded' });
  }

  try {
    db.prepare('INSERT INTO teams (id, projectName, specialization, members, mentorId) VALUES (?, ?, ?, ?, ?)').run(
      id, projectName, specialization, JSON.stringify(members), mentorId
    );
    res.status(201).json({ id, projectName, specialization, members, mentorId });
  } catch (e) {
    return res.status(400).json({ error: 'DBError', message: e.message });
  }
});

app.put('/api/teams/:id', (req, res) => {
  const id = req.params.id;
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(id);
  if (!team) return res.status(404).json({ error: 'NotFound', message: 'Team not found' });

  const { projectName, specialization, members, mentorId } = req.body;
  const newSpec = specialization || team.specialization;
  if (!specializationExists(newSpec)) return res.status(400).json({ error: 'ValidationError', message: 'Unknown specialization' });

  if (mentorId) {
    const mentor = db.prepare('SELECT * FROM mentors WHERE id = ?').get(mentorId);
    if (!mentor) return res.status(400).json({ error: 'ValidationError', message: 'mentor not found' });
    if (mentor.specialization !== newSpec) return res.status(400).json({ error: 'ValidationError', message: 'Team specialization does not match mentor specialization' });
    const cnt = db.prepare('SELECT COUNT(*) AS c FROM teams WHERE mentorId = ? AND id != ?').get(mentorId, id).c;
    if (cnt >= MAX_TEAMS_PER_MENTOR) return res.status(400).json({ error: 'ValidationError', message: 'Mentor team limit exceeded' });
  }

  const updatedMembers = members !== undefined ? JSON.stringify(members) : team.members;
  db.prepare('UPDATE teams SET projectName = COALESCE(?, projectName), specialization = ?, members = ?, mentorId = ? WHERE id = ?')
    .run(projectName, newSpec, updatedMembers, mentorId || null, id);

  const updated = db.prepare('SELECT id, projectName, specialization, members, mentorId FROM teams WHERE id = ?').get(id);
  updated.members = JSON.parse(updated.members);
  res.json(updated);
});

app.delete('/api/teams/:id', (req, res) => {
  const id = req.params.id;
  const info = db.prepare('DELETE FROM teams WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'NotFound', message: 'Team not found' });
  res.json({ success: true });
});

// Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on ${PORT}. Max teams per mentor = ${MAX_TEAMS_PER_MENTOR}`));
