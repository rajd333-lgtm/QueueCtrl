const { exec } = require('child_process');
const Database = require('./database');
const { loadConfig, calculateBackoff } = require('./config');

let running = true;

function executeCommand(command) {
    return new Promise((resolve) => {
        const timeout = 300000; // 5 minutes
        const child = exec(command, { timeout }, (error, stdout, stderr) => {
            if (error) {
                resolve({ success: false, output: stderr || error.message });
            } else {
                resolve({ success: true, output: stdout });
            }
        });
        
        child.on('error', (err) => {
            resolve({ success: false, output: err.message });
        });
    });
}

async function processJob(job, db, config) {
    console.log(`[Worker] Processing job: ${job.id}`);
    
    await db.updateJob(job.id, 'processing', job.attempts);
    
    const result = await executeCommand(job.command);
    
    if (result.success) {
        console.log(`[Worker] Job ${job.id} completed successfully`);
        await db.updateJob(job.id, 'completed', job.attempts + 1);
    } else {
        const newAttempts = job.attempts + 1;
        
        if (newAttempts > job.max_retries) {
            console.log(`[Worker] Job ${job.id} failed permanently, moving to DLQ`);
            await db.updateJob(job.id, 'dead', newAttempts);
        } else {
            const backoffTime = calculateBackoff(newAttempts);
            console.log(`[Worker] Job ${job.id} failed, retry ${newAttempts}/${job.max_retries} in ${backoffTime}s`);
            
            setTimeout(async () => {
                await db.updateJob(job.id, 'pending', newAttempts);
            }, backoffTime * 1000);
            
            await db.updateJob(job.id, 'processing', newAttempts);
        }
    }
}

async function workerLoop() {
    const db = new Database();
    const config = loadConfig();
    
    console.log('[Worker] Started, polling for jobs...');
    
    process.on('SIGINT', () => {
        console.log('[Worker] Shutting down...');
        running = false;
        db.close();
        process.exit(0);
    });
    
    process.on('SIGTERM', () => {
        console.log('[Worker] Shutting down...');
        running = false;
        db.close();
        process.exit(0);
    });
    
    while (running) {
        try {
            const job = await db.getPendingJob();
            
            if (job) {
                await processJob(job, db, config);
            } else {
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
        } catch (err) {
            console.error('[Worker] Error:', err.message);
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
    }
    
    db.close();
}

module.exports = { workerLoop };
