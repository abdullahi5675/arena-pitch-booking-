const { Client } = require("pg");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const dbConfig = {
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '5432'),
};

const dbName = process.env.DB_NAME || "pitch_booking";

async function createDatabase() {
  const client = new Client({
    ...dbConfig,
    database: "postgres", // Connect to default postgres database first
  });

  try {
    await client.connect();

    // Check if database exists
    const res = await client.query(
      `SELECT 1 FROM pg_database WHERE datname = '${dbName}'`,
    );

    if (res.rowCount === 0) {
      console.log(`Database '${dbName}' does not exist. Creating...`);
      await client.query(`CREATE DATABASE "${dbName}"`);
      console.log(`✅ Database '${dbName}' created successfully.`);
    } else {
      console.log(`ℹ️ Database '${dbName}' already exists.`);
    }
  } catch (err) {
    console.error("❌ Error checking/creating database:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

async function initializeTables() {
  const client = new Client({
    ...dbConfig,
    database: dbName,
  });

  try {
    await client.connect();

    // Read SQL file
    const sqlPath = path.join(__dirname, "setup-db.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");

    // Execute SQL commands
    console.log("Running setup-db.sql...");
    await client.query(sql);
    console.log("✅ Tables and initial pricing created successfully.");

    // Helper to seed user
    async function seedUser(username, email, password, role, isAdmin, phone) {
      const existing = await client.query("SELECT id FROM users WHERE LOWER(email) = LOWER($1)", [email]);
      const hashed = await bcrypt.hash(password, 10);
      if (existing.rowCount === 0) {
        await client.query(
          `INSERT INTO users (username, email, password, role, is_admin, phone)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [username, email, hashed, role, isAdmin, phone]
        );
        console.log(`✅ Seeded ${role.toUpperCase()} account: ${email} (Password: ${password})`);
      } else {
        await client.query(
          `UPDATE users SET password = $1, role = $2, is_admin = $3, phone = $4 WHERE LOWER(email) = LOWER($5)`,
          [hashed, role, isAdmin, phone, email]
        );
        console.log(`ℹ️ Updated ${role.toUpperCase()} account: ${email}`);
      }
    }

    // 1. Pitch Owner Account
    await seedUser("Pitch Owner", "admin@pitchbooking.com", "admin123", "owner", true, "08011112222");
    await seedUser("Pitch Owner Executive", "owner@pitchbooking.com", "owner123", "owner", true, "08011112222");

    // 2. Facility Manager Account
    await seedUser("Facility Manager", "manager@pitchbooking.com", "manager123", "manager", false, "08033334444");

    // 3. Demo Team Captain Account
    await seedUser("Captain Musa", "captain@pitchpro.com", "captain123", "captain", false, "08098765432");

  } catch (err) {
    console.error("❌ Error initializing tables:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

async function run() {
  await createDatabase();
  await initializeTables();
  console.log("🚀 All database migrations and seeders finished!");
  process.exit(0);
}

run();
