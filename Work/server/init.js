const Database = require('better-sqlite3');
const db = new Database('./database.db');

function init() {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS specializations (
      name TEXT PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS mentors (
      id TEXT PRIMARY KEY,
      fullname TEXT NOT NULL,
      specialization TEXT NOT NULL,
      FOREIGN KEY (specialization) REFERENCES specializations(name)
    );
    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      projectName TEXT NOT NULL,
      specialization TEXT NOT NULL,
      members TEXT NOT NULL,
      mentorId TEXT,
      FOREIGN KEY (specialization) REFERENCES specializations(name),
      FOREIGN KEY (mentorId) REFERENCES mentors(id)
    );
  `);

  const specs = ['Экология','Модели исследования операций','Экономика','Приложения САПР на макроуровне','Электронные вычислительные машины','Технологии разработки веб-приложений','Компьютерная графика','Модели и методы анализа проектных решений'];
  const insertSpec = db.prepare('INSERT OR IGNORE INTO specializations (name) VALUES (?)');
  const insertMentor = db.prepare('INSERT OR IGNORE INTO mentors (id, fullname, specialization) VALUES (?, ?, ?)');
  const insertTeam = db.prepare('INSERT OR IGNORE INTO teams (id, projectName, specialization, members, mentorId) VALUES (?, ?, ?, ?, ?)');

  const tx = db.transaction(() => {
    specs.forEach(s => insertSpec.run(s));
    // Initial data
    insertMentor.run('m-ivanov', 'Иванов Иван', 'Экология');
    insertMentor.run('m-smirnov', 'Смирнов Петр', 'Модели исследования операций');

    insertTeam.run('t-alpha', 'Проект Alpha', 'Экология', JSON.stringify(['Андрей','Ольга']), 'm-ivanov');
    insertTeam.run('t-beta', 'Проект Beta', 'Модели исследования операций', JSON.stringify(['Елена','Игорь']), 'm-smirnov');
  });

  tx();
  console.log('DB initialized and sample data inserted (if not present). File: ./database.db');
}

init();
