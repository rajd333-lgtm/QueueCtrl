#!/usr/bin/env node

const { execSync } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);

if (args.length < 2) {
    console.error('Usage: node enqueue.js <job_id> <command> [max_retries]');
    process.exit(1);
}

const jobId = args[0];
const command = args[1];
const maxRetries = args[2] ? parseInt(args[2]) : undefined;

const jobSpec = {
    job_id: jobId,
    command: command
};

if (maxRetries !== undefined) {
    jobSpec.max_retries = maxRetries;
}

const jsonStr = JSON.stringify(jobSpec);
const escapedJson = jsonStr.replace(/"/g, '""');

try {
    execSync(`node "${path.join(__dirname, 'queuectl.js')}" enqueue "${escapedJson}"`, {
        stdio: 'inherit',
        shell: true
    });
} catch (err) {
    process.exit(1);
}
