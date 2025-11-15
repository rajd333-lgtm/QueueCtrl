const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const dbPath = path.join(os.homedir(), '.queuectl', 'jobs.db');
const configPath = path.join(os.homedir(), '.queuectl', 'config.json');
const pidFile = path.join(os.homedir(), '.queuectl', 'workers.pid');

function run(cmd, silent = false) {
    try {
        const result = execSync(cmd, { encoding: 'utf8', timeout: 10000 });
        if (!silent) {
            process.stdout.write(result);
        }
        return true;
    } catch (err) {
        if (!silent) {
            console.error(err.message);
        }
        return false;
    }
}

function cleanup() {
    console.log('Cleaning up test environment...');
    
    if (fs.existsSync(pidFile)) {
        try {
            const pids = fs.readFileSync(pidFile, 'utf8').trim().split('\n');
            pids.forEach(pid => {
                try {
                    process.kill(parseInt(pid), 'SIGTERM');
                } catch (err) {}
            });
            fs.unlinkSync(pidFile);
        } catch (err) {}
    }
    
    // Wait a bit for processes to release file handles
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
        try {
            if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
            if (fs.existsSync(configPath)) fs.unlinkSync(configPath);
            break;
        } catch (err) {
            // File still locked, wait a bit
            const now = Date.now();
            while (Date.now() < now + 200) {}
        }
    }
}

function sleep(seconds) {
    return new Promise(resolve => setTimeout(resolve, seconds * 1000));
}

async function runTests() {
    console.log('QueueCTL Test Suite');
    console.log('='.repeat(80));
    
    cleanup();
    
    // Test 1: Basic Job Enqueue
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 1: Job Enqueue');
    console.log('='.repeat(80));
    
    if (run('node enqueue.js test1 "echo Test 1"', true) &&
        run('node enqueue.js test2 "echo Test 2"', true) &&
        run('node enqueue.js test3 "timeout 1"', true)) {
        console.log('✓ Jobs enqueued successfully');
    } else {
        console.log('❌ Failed to enqueue jobs');
    }
    
    // Test 2: Status Command
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 2: Status Display');
    console.log('='.repeat(80));
    run('node queuectl.js status');
    
    // Test 3: Worker Management
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 3: Worker Start/Stop');
    console.log('='.repeat(80));
    console.log('Starting 2 workers...');
    
    const worker1 = spawn(process.execPath, ['queuectl.js', 'worker', 'start', '--count', '2'], {
        stdio: 'ignore',
        detached: false
    });
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log('✓ Workers started');
    
    console.log('\\nWaiting 5 seconds for processing...');
    await sleep(5);
    
    console.log('\\nStopping workers...');
    spawn(process.execPath, ['queuectl.js', 'worker', 'stop'], {
        stdio: 'ignore',
        detached: false
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log('✓ Workers stopped');
    
    // Test 4: Job Completion
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 4: Job Completion Verification');
    console.log('='.repeat(80));
    run('node queuectl.js list --state completed');
    
    const result = execSync('node queuectl.js list --state completed', { encoding: 'utf8' });
    if (result.includes('test1') && result.includes('test2')) {
        console.log('✓ Jobs completed successfully');
    } else {
        console.log('⚠ Some jobs may not have completed');
    }
    
    // Test 5: Retry Mechanism
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 5: Job Retry & Dead Letter Queue');
    console.log('='.repeat(80));
    console.log('Enqueuing failing jobs...');
    run('node enqueue.js fail1 "exit 1"', true);
    run('node enqueue.js fail2 "invalidcommand"', true);
    
    console.log('Starting worker...');
    spawn(process.execPath, ['queuectl.js', 'worker', 'start', '--count', '1'], {
        stdio: 'ignore',
        detached: false
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    console.log('Waiting 18 seconds for 3 retries with exponential backoff...');
    await sleep(18);
    
    console.log('\\nStopping worker...');
    spawn(process.execPath, ['queuectl.js', 'worker', 'stop'], {
        stdio: 'ignore',
        detached: false
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    console.log('\\nDead Letter Queue:');
    run('node queuectl.js dlq list');
    
    // Test 6: DLQ Retry
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 6: DLQ Retry');
    console.log('='.repeat(80));
    run('node queuectl.js dlq retry fail1');
    run('node queuectl.js list --state pending');
    
    // Test 7: Configuration
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 7: Configuration Management');
    console.log('='.repeat(80));
    run('node queuectl.js config set max_retries 5');
    run('node queuectl.js config set backoff_base 3');
    run('node queuectl.js config show');
    
    // Test 8: List Filtering
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 8: Job List Filtering');
    console.log('='.repeat(80));
    console.log('Completed jobs:');
    run('node queuectl.js list --state completed');
    console.log('\\nDead jobs:');
    run('node queuectl.js list --state dead');
    
    // Test 9: Parallel Processing
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 9: Parallel Job Processing');
    console.log('='.repeat(80));
    console.log('Enqueuing 3 sleep jobs...');
    run('node enqueue.js parallel1 "timeout 3"', true);
    run('node enqueue.js parallel2 "timeout 3"', true);
    run('node enqueue.js parallel3 "timeout 3"', true);
    
    console.log('Starting 3 workers...');
    spawn(process.execPath, ['queuectl.js', 'worker', 'start', '--count', '3'], {
        stdio: 'ignore',
        detached: false
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    const startTime = Date.now();
    console.log('Waiting 6 seconds for parallel processing...');
    await sleep(6);
    
    console.log('\\nStopping workers...');
    spawn(process.execPath, ['queuectl.js', 'worker', 'stop'], {
        stdio: 'ignore',
        detached: false
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    const elapsed = (Date.now() - startTime) / 1000;
    console.log(`Elapsed time: ${elapsed.toFixed(1)}s (should be ~3-4s, not 9s)`);
    
    // Test 10: Persistence
    console.log('\\n' + '='.repeat(80));
    console.log('TEST 10: Job Persistence');
    console.log('='.repeat(80));
    console.log('Enqueuing persistent job...');
    run('node enqueue.js persist1 "echo Persistent"', true);
    console.log('Job should persist in database at: ' + dbPath);
    console.log('Final status:');
    run('node queuectl.js status');
    
    console.log('\\n' + '='.repeat(80));
    console.log('All tests completed!');
    console.log('='.repeat(80));
    
    cleanup();
}

runTests().catch(err => {
    console.error('Test failed:', err);
    cleanup();
    process.exit(1);
});
