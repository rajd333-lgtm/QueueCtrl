#!/usr/bin/env node

const { Command } = require('commander');
const { workerLoop } = require('./worker');
const commands = require('./commands');

const program = new Command();

program
    .name('queuectl')
    .description('CLI-based background job queue system')
    .version('1.0.0');

program
    .command('enqueue')
    .description('Add a job to the queue')
    .argument('<job>', 'Job specification as JSON string')
    .action(commands.enqueueJob);

const worker = program.command('worker').description('Worker management');

worker
    .command('start')
    .description('Start worker processes')
    .option('-c, --count <number>', 'Number of workers to start', '1')
    .action(commands.startWorkers);

worker
    .command('stop')
    .description('Stop all worker processes')
    .action(commands.stopWorkers);

worker
    .command('run')
    .description('Run worker loop (internal use)')
    .action(() => {
        workerLoop();
    });

program
    .command('status')
    .description('Show queue status and list all jobs')
    .action(commands.showStatus);

program
    .command('list')
    .description('List jobs')
    .option('-s, --state <state>', 'Filter by state (pending, processing, completed, dead)')
    .action(commands.listJobs);

const dlq = program.command('dlq').description('Dead Letter Queue management');

dlq
    .command('list')
    .description('List jobs in DLQ')
    .action(commands.dlqList);

dlq
    .command('retry')
    .description('Retry a job from DLQ')
    .argument('<job_id>', 'Job ID to retry')
    .action((job_id) => commands.dlqRetry({ job_id }));

const config = program.command('config').description('Configuration management');

config
    .command('set')
    .description('Set configuration value')
    .argument('<key>', 'Configuration key (max_retries or backoff_base)')
    .argument('<value>', 'Configuration value')
    .action((key, value) => commands.configSet({ key, value }));

config
    .command('show')
    .description('Show current configuration')
    .action(commands.configShow);

program.parse();
