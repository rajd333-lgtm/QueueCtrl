const sqlite3 = require('sqlite3');
const path = require('path');
const fs = require('fs');
const os = require('os');

class Database {
    constructor() {
        const homeDir = os.homedir();
        const dataDir = path.join(homeDir, '.queuectl');
        
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        
        this.dbPath = path.join(dataDir, 'jobs.db');
        this.db = new sqlite3.Database(this.dbPath);
        this.initialized = false;
        this.initPromise = this.initDb();
    }

    initDb() {
        return new Promise((resolve, reject) => {
            this.db.run(`
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    command TEXT NOT NULL,
                    state TEXT DEFAULT 'pending',
                    attempts INTEGER DEFAULT 0,
                    max_retries INTEGER DEFAULT 3,
                    created_at TIMESTAMP DEFAULT (datetime('now'))
                )
            `, (err) => {
                if (err) reject(err);
                else {
                    this.initialized = true;
                    resolve();
                }
            });
        });
    }

    async addJob(jobId, command, maxRetries = 3) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.run(
                'INSERT INTO jobs (id, command, max_retries) VALUES (?, ?, ?)',
                [jobId, command, maxRetries],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
    }

    async updateJob(jobId, state, attempts) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE jobs SET state = ?, attempts = ? WHERE id = ?',
                [state, attempts, jobId],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
    }

    async getJob(jobId) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.get(
                'SELECT * FROM jobs WHERE id = ?',
                [jobId],
                (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                }
            );
        });
    }

    async getPendingJob() {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.get(
                "SELECT * FROM jobs WHERE state = 'pending' ORDER BY created_at LIMIT 1",
                (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                }
            );
        });
    }

    async listJobs(state = null) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            let query = 'SELECT * FROM jobs';
            let params = [];
            
            if (state) {
                query += ' WHERE state = ?';
                params.push(state);
            }
            
            query += ' ORDER BY created_at';
            
            this.db.all(query, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });
    }

    async getStatus() {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.all(
                'SELECT state, COUNT(*) as count FROM jobs GROUP BY state',
                (err, rows) => {
                    if (err) reject(err);
                    else {
                        const status = {
                            pending: 0,
                            processing: 0,
                            completed: 0,
                            dead: 0
                        };
                        
                        (rows || []).forEach(row => {
                            status[row.state] = row.count;
                        });
                        
                        resolve(status);
                    }
                }
            );
        });
    }

    close() {
        this.db.close();
    }
}

module.exports = Database;
