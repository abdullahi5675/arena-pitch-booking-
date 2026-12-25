const pool = require('./models/db');

async function migrate() {
  try {
    console.log('Running QR & live match timer migration...');
    await pool.query(`
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS pass_code VARCHAR(50);
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS check_in_time TIMESTAMP;
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMP;
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS is_checked_in BOOLEAN DEFAULT FALSE;
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS is_expired BOOLEAN DEFAULT FALSE;
      CREATE INDEX IF NOT EXISTS idx_bookings_pass_code ON bookings(pass_code);
    `);
    console.log('✅ QR Code, Pass Code & Live Match Timer columns added successfully!');
  } catch (err) {
    console.error('Migration error:', err.message);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

migrate();
