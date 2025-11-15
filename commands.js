const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const Database = require('./database');
const { loadConfig, saveConfig } = require('./config');

const pidFile = path.join(os.homedir(), '.queuectl', 'workers.pid');

async function enqueueJob(jobString) {
    const db = new Database();
    
    try {
        const jobSpec = JSON.parse(jobString);
        const config = loadConfig();
        const maxRetries = jobSpec.max_retries || config.max_retries;
        
        await db.addJob(jobSpec.job_id, jobSpec.command, maxRetries);
        console.log(`Job "${jobSpec.job_id}" enqueued successfully`);
    } catch (err) {
        console.error('Error enqueuing job:', err.message);
        process.exit(1);
    } finally {
        db.close();
    }
}

function startWorkers(args) {
    const count = args.count || 1;
    const pids = [];
    
    for (let i = 0; i < count; i++) {
        const worker = spawn(process.execPath, [path.join(__dirname, 'queuectl.js'), 'worker', 'run'], {
            detached: true,
            stdio: 'ignore'
        });
        
        worker.unref();
        pids.push(worker.pid);
    }
    
    const dir = path.dirname(pidFile);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    
    let existingPids = [];
    if (fs.existsSync(pidFile)) {
        const content = fs.readFileSync(pidFile, 'utf8').trim();
        if (content) {
            existingPids = content.split('\n').map(p => parseInt(p)).filter(p => !isNaN(p));
        }
    }
    
    const allPids = [...existingPids, ...pids];
    fs.writeFileSync(pidFile, allPids.join('\n'));
    
    console.log(`Started ${count} worker(s)`);
}

function stopWorkers() {
    if (!fs.existsSync(pidFile)) {
        console.log('No workers running');
        return;
    }
    
    const content = fs.readFileSync(pidFile, 'utf8').trim();
    if (!content) {
        console.log('No workers running');
        fs.unlinkSync(pidFile);
        return;
    }
    
    const pids = content.split('\n').map(p => parseInt(p)).filter(p => !isNaN(p));
    let stopped = 0;
    
    pids.forEach(pid => {
        try {
            process.kill(pid, 'SIGTERM');
            stopped++;
        } catch (err) {
            // Process already dead
        }
    });
    
    fs.unlinkSync(pidFile);
    console.log(`Stopped ${stopped} worker(s)`);
}

async function showStatus() {
    const db = new Database();
    
    try {
        const status = await db.getStatus();
        
        let activeWorkers = 0;
        if (fs.existsSync(pidFile)) {
            const content = fs.readFileSync(pidFile, 'utf8').trim();
            if (content) {
                const pids = content.split('\n').map(p => parseInt(p)).filter(p => !isNaN(p));
                pids.forEach(pid => {
                    try {
                        process.kill(pid, 0);
                        activeWorkers++;
                    } catch (err) {
                        // Process not running
                    }
                });
            }
        }
        
        console.log(`Active Workers: ${activeWorkers}`);
        console.log('');
        console.log('ID'.padEnd(20) + 'State'.padEnd(15) + 'Command');
        console.log('-'.repeat(70));
        
        const jobs = await db.listJobs();
        jobs.forEach(job => {
            console.log(
                job.id.padEnd(20) +
                job.state.padEnd(15) +
                job.command
            );
        });
    } finally {
        db.close();
    }
}

async function listJobs(args) {
    const db = new Database();
    
    try {
        const jobs = await db.listJobs(args.state);
        
        console.log('ID'.padEnd(20) + 'State'.padEnd(15) + 'Attempts'.padEnd(12) + 'Command');
        console.log('-'.repeat(80));
        
        jobs.forEach(job => {
            console.log(
                job.id.padEnd(20) +
                job.state.padEnd(15) +
                `${job.attempts}/${job.max_retries}`.padEnd(12) +
                job.command
            );
        });
    } finally {
        db.close();
    }
}

async function dlqList() {
    const db = new Database();
    
    try {
        const jobs = await db.listJobs('dead');
        
        console.log('Dead Letter Queue:');
        console.log('ID'.padEnd(20) + 'Attempts'.padEnd(12) + 'Command');
        console.log('-'.repeat(80));
        
        jobs.forEach(job => {
            console.log(
                job.id.padEnd(20) +
                `${job.attempts}`.padEnd(12) +
                job.command
            );
        });
    } finally {
        db.close();
    }
}

async function dlqRetry(args) {
    const db = new Database();
    
    try {
        const job = await db.getJob(args.job_id);
        
        if (!job) {
            console.error(`Job "${args.job_id}" not found`);
            process.exit(1);
        }
        
        if (job.state !== 'dead') {
            console.error(`Job "${args.job_id}" is not in DLQ (state: ${job.state})`);
            process.exit(1);
        }
        
        await db.updateJob(args.job_id, 'pending', 0);
        console.log(`Job "${args.job_id}" moved back to queue`);
    } finally {
        db.close();
    }
}

function configSet(args) {
    const config = loadConfig();
    const value = parseInt(args.value);
    
    if (isNaN(value) || value < 0) {
        console.error('Value must be a positive number');
        process.exit(1);
    }
    
    config[args.key] = value;
    saveConfig(config);
    console.log(`Configuration updated: ${args.key} = ${value}`);
}

function configShow() {
    const config = loadConfig();
    console.log('Configuration:');
    Object.entries(config).forEach(([key, value]) => {
        console.log(`  ${key}: ${value}`);
    });
}

module.exports = {
    enqueueJob,
    startWorkers,
    stopWorkers,
    showStatus,
    listJobs,
    dlqList,
    dlqRetry,
    configSet,
    configShow
};
