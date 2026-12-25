const bcrypt = require('bcryptjs');
const pool = require('./models/db');

async function resetAdmin() {
  try {
    const hash = await bcrypt.hash('admin123', 10);
    await pool.query('UPDATE users SET password = $1 WHERE username = $2', [hash, 'admin']);
    console.log('✅ Admin password updated to valid bcrypt hash of "admin123"');
  } catch (err) {
    console.error('Error updating admin:', err);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

resetAdmin();
