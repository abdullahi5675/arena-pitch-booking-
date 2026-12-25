const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { DatabaseSync } = require('node:sqlite');
require('dotenv').config();

// Store SQLite database in project root folder: data/pitch_booking.sqlite
const defaultDbDir = path.join(__dirname, '..', 'data');
const dbPath = process.env.DB_PATH || path.join(defaultDbDir, 'pitch_booking.sqlite');
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA journal_mode = WAL;');
sqlite.exec('PRAGMA foreign_keys = ON;');

console.log(`🗄️  Using SQLite database at: ${dbPath}`);

// Convert PostgreSQL-style $1, $2 placeholders (including repeated ones) to SQLite ? placeholders
function normalizeSqlAndParams(sql, params = []) {
  const expandedParams = [];
  let text = String(sql)
    .replace(/\bNOW\(\)/gi, "datetime('now')")
    .replace(/::(VARCHAR|TEXT|INT|INTEGER|NUMERIC|BOOLEAN|INTERVAL)/gi, '');

  text = text.replace(/\$(\d+)/g, (_, idxStr) => {
    const idx = parseInt(idxStr, 10) - 1;
    let val = params[idx];
    if (val instanceof Date) {
      val = val.toISOString();
    } else if (typeof val === 'boolean') {
      val = val ? 1 : 0;
    } else if (val === undefined) {
      val = null;
    }
    expandedParams.push(val);
    return '?';
  });

  return { text, values: expandedParams };
}

// Convert numeric SQLite boolean fields back to real booleans for consistency
function normalizeRow(row) {
  if (!row || typeof row !== 'object') return row;
  const boolFields = ['is_admin', 'is_active', 'is_checked_in', 'is_expired'];
  const out = { ...row };
  for (const field of boolFields) {
    if (field in out && (out[field] === 0 || out[field] === 1)) {
      out[field] = out[field] === 1;
    }
  }
  return out;
}

const pool = {
  dbPath,
  sqlite,

  // pg-compatible async query helper returning { rows, rowCount }
  query: async (sql, params = []) => {
    const { text, values } = normalizeSqlAndParams(sql, params);
    const trimmed = text.trim();
    const isSelectOrReturning = /^(SELECT|PRAGMA|WITH)\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed);

    const stmt = sqlite.prepare(text);
    if (isSelectOrReturning) {
      const rows = stmt.all(...values).map(normalizeRow);
      return { rows, rowCount: rows.length };
    } else {
      const info = stmt.run(...values);
      return { rows: [], rowCount: info.changes || 0, lastInsertRowid: Number(info.lastInsertRowid || 0) };
    }
  },

  end: async () => {
    try {
      sqlite.close();
    } catch (e) {
      // ignore if already closed
    }
  },

  on: () => {}
};

function initSchemaAndSeed() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      phone TEXT DEFAULT '',
      role TEXT DEFAULT 'captain' CHECK (role IN ('captain', 'manager', 'owner', 'admin')),
      is_admin INTEGER DEFAULT 0,
      reset_code TEXT,
      reset_code_expires TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_name TEXT UNIQUE NOT NULL,
      captain_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pricing_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      hourly_rate REAL NOT NULL DEFAULT 15000,
      description TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now')),
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      guest_name TEXT,
      guest_email TEXT,
      guest_phone TEXT,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      duration_hours INTEGER NOT NULL CHECK (duration_hours IN (1, 2, 3, 4, 5, 6, 8)),
      purpose TEXT NOT NULL,
      home_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      opponent_team_name TEXT,
      opponent_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      event_description TEXT DEFAULT '',
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
      amount REAL DEFAULT 0,
      hourly_rate_at_booking REAL DEFAULT 15000,
      payment_status TEXT DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
      payment_reference TEXT,
      paid_at TEXT,
      pass_code TEXT UNIQUE,
      is_checked_in INTEGER DEFAULT 0,
      is_expired INTEGER DEFAULT 0,
      check_in_time TEXT,
      check_out_time TEXT,
      rejection_reason TEXT,
      approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      approved_at TEXT,
      rejected_at TEXT,
      admin_notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      subject TEXT DEFAULT '',
      message TEXT NOT NULL,
      status TEXT DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
      reply TEXT,
      replied_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      replied_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT DEFAULT 'System',
      actor_role TEXT DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(booking_date);
    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
    CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON bookings(payment_status);
    CREATE INDEX IF NOT EXISTS idx_bookings_pass_code ON bookings(pass_code);
    CREATE INDEX IF NOT EXISTS idx_bookings_guest_phone ON bookings(guest_phone);
    CREATE INDEX IF NOT EXISTS idx_bookings_guest_email ON bookings(guest_email);
    CREATE INDEX IF NOT EXISTS idx_enquiries_ref ON enquiries(reference_code);
    CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at);
  `);

  // Seed default activities if empty
  const activityCount = sqlite.prepare('SELECT COUNT(*) AS cnt FROM pricing_categories').get().cnt;
  if (activityCount === 0) {
    const insertActivity = sqlite.prepare(`
      INSERT INTO pricing_categories (category, name, hourly_rate, description, is_active)
      VALUES (?, ?, ?, ?, 1)
    `);
    const defaults = [
      ['football_match', 'Standard 7-a-side Football Match', 15000, '2 Teams (Home vs Away), floodlights & pitch lines'],
      ['training', 'Squad Training & Drills', 12000, 'Single team tactical training, cones, bibs & agility drills'],
      ['event', 'Community & Corporate Tournament/Event', 25000, 'Tournaments, corporate leagues, sports day & ceremonies'],
      ['wedding', 'Wedding Reception & Celebrations', 35000, 'Large gatherings, open-air turf setups & festivities'],
      ['other', 'Other Custom Pitch Activities', 20000, 'Photography, filming, fitness bootcamps & special sessions']
    ];
    for (const row of defaults) {
      insertActivity.run(...row);
    }
    console.log('✅ Seeded default activities & pricing into SQLite.');
  }

  // Seed default Owner & Manager accounts if missing
  const seedUser = (username, email, password, role, isAdmin, phone) => {
    const existing = sqlite.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
    if (!existing) {
      const hashed = bcrypt.hashSync(password, 10);
      sqlite.prepare(`
        INSERT INTO users (username, email, password, role, is_admin, phone)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(username, email, hashed, role, isAdmin ? 1 : 0, phone);
      console.log(`✅ Seeded ${role.toUpperCase()} account: ${email} / ${password}`);
    }
  };

  seedUser('Pitch Owner', 'admin@pitchbooking.com', 'admin123', 'owner', true, '08011112222');
  seedUser('Facility Manager', 'manager@pitchbooking.com', 'manager123', 'manager', false, '08033334444');
}

initSchemaAndSeed();

pool.migrate = async () => initSchemaAndSeed();

module.exports = pool;
