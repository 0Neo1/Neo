const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Database file path
const dbPath = path.resolve(__dirname, 'neo_database.sqlite');

// Create database connection
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        // Enable WAL mode for better concurrency
        db.run('PRAGMA journal_mode = WAL;', (err) => {
            if (err) console.error('Failed to enable WAL mode:', err);
            else console.log('WAL mode enabled.');
        });
        initializeSchema();
    }
});

function initializeSchema() {
    db.serialize(() => {
        // Users Table
        db.run(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

        // Cookies Table
        db.run(`CREATE TABLE IF NOT EXISTS cookies (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      website_name TEXT NOT NULL,
      website_url TEXT NOT NULL,
      domain TEXT,
      cookie_count INTEGER,
      cookies_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_used DATETIME,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`);

        // Sessions Table
        db.run(`CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      website_name TEXT NOT NULL,
      url TEXT NOT NULL,
      cookies_json TEXT NOT NULL,
      encrypted_data TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_used DATETIME,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`);

        console.log('Database schema initialized.');
    });
}

// Promisify helper for async/await
function query(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function run(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve(this);
        });
    });
}

function get(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

module.exports = {
    db,
    query,
    run,
    get
};
