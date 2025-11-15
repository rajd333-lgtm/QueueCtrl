# QueueCTL - Node.js Version

A CLI-based background job queue system built with Node.js. This is a production-ready job queue that manages background tasks with worker processes, automatic retries with exponential backoff, and persistent storage.

## Features

- ✅ **Job Enqueue** - Add jobs to the queue with JSON specification
- ✅ **Multiple Workers** - Run multiple background worker processes in parallel
- ✅ **Exponential Backoff** - Automatic retry with configurable exponential backoff (default: 2^attempts seconds)
- ✅ **Dead Letter Queue** - Failed jobs moved to DLQ after max retries for later inspection/retry
- ✅ **SQLite Persistence** - Jobs persist across system restarts
- ✅ **Configurable** - Adjust retry limits and backoff strategy
- ✅ **Process Management** - Start/stop workers with PID tracking
- ✅ **Job State Tracking** - Monitor job states: pending, processing, completed, dead
- ✅ **Zero External Dependencies** - Uses only Node.js built-in modules (sqlite3 and commander for CLI)

## Installation

```bash
npm install
```

Dependencies:
- `sqlite3` - Database for job persistence
- `commander` - CLI argument parsing

## Quick Start

```bash
# Enqueue a job
node enqueue.js myjob "echo Hello World"

# Start 2 worker processes
node queuectl.js worker start --count 2

# Check status
node queuectl.js status

# Stop workers
node queuectl.js worker stop
```

## Usage

### Enqueue Jobs

Add a new job to the queue:

```bash
node enqueue.js <job_id> <command> [max_retries]
```

**Examples:**
```bash
# Basic job
node enqueue.js job1 "echo Hello World"

# Job with custom retry limit
node enqueue.js job2 "node script.js" 5

# Job that might fail
node enqueue.js backup "powershell -File backup.ps1" 3
```

### Worker Management

**Start Workers:**
```bash
node queuectl.js worker start --count <number>
```

Examples:
```bash
node queuectl.js worker start --count 1    # Start 1 worker
node queuectl.js worker start --count 4    # Start 4 workers
```

**Stop Workers:**
```bash
node queuectl.js worker stop
```

This stops all running workers gracefully.

### Check Status

View all jobs and active workers:

```bash
node queuectl.js status
```

Output:
```
Active Workers: 2

ID                  State          Command
----------------------------------------------------------------------
job1                completed      echo Hello
job2                processing     node script.js
job3                pending        backup.bat
```

### List Jobs

**List all jobs:**
```bash
node queuectl.js list
```

**Filter by state:**
```bash
node queuectl.js list --state pending
node queuectl.js list --state processing
node queuectl.js list --state completed
node queuectl.js list --state dead
```

Output includes attempts and max retries:
```
ID                  State          Attempts    Command
--------------------------------------------------------------------------------
job1                completed      1/3         echo Test
job2                dead           4/3         exit 1
```

### Dead Letter Queue (DLQ)

Jobs that fail after all retry attempts are moved to the Dead Letter Queue.

**View DLQ:**
```bash
node queuectl.js dlq list
```

**Retry a job from DLQ:**
```bash
node queuectl.js dlq retry <job_id>
```

Example:
```bash
node queuectl.js dlq retry failed_job
```

This resets the job's attempts to 0 and moves it back to pending state.

### Configuration

**Set configuration values:**
```bash
node queuectl.js config set <key> <value>
```

Available keys:
- `max_retries` - Maximum retry attempts (default: 3)
- `backoff_base` - Base for exponential backoff calculation (default: 2)

Examples:
```bash
node queuectl.js config set max_retries 5
node queuectl.js config set backoff_base 3
```

**View current configuration:**
```bash
node queuectl.js config show
```

Output:
```
Configuration:
  max_retries: 3
  backoff_base: 2
```

## How It Works

### Job Lifecycle

1. **Enqueue** - Job is added with state `pending`
2. **Processing** - Worker picks up job and changes state to `processing`
3. **Success** - Job completes successfully → state changes to `completed`
4. **Failure** - Job fails:
   - If attempts < max_retries: Wait exponentially, then retry
   - If attempts >= max_retries: Move to `dead` state (DLQ)

### Exponential Backoff

When a job fails, it waits before retrying. The wait time grows exponentially:

- **1st retry**: 2^1 = 2 seconds
- **2nd retry**: 2^2 = 4 seconds  
- **3rd retry**: 2^3 = 8 seconds

Formula: `delay = backoff_base ^ attempts`

You can adjust `backoff_base` to change the growth rate (e.g., base 3 gives 3s, 9s, 27s).

### Worker Polling

Workers poll the database every 2 seconds for pending jobs. When found:
1. Lock job by setting state to `processing`
2. Execute the command
3. Update job state based on result

### Persistence

All jobs are stored in SQLite at `~/.queuectl/jobs.db`. Jobs persist across:
- System restarts
- Worker crashes
- Application updates

## Testing & Demo

### Run Test Suite

Execute all 10 automated tests:

```bash
node run_tests.js
```

Tests cover:
1. Job enqueue
2. Status display
3. Worker start/stop
4. Job completion
5. Retry mechanism & DLQ
6. DLQ retry
7. Configuration management
8. Job list filtering
9. Parallel processing
10. Persistence

### Run Demo

See all features in action:

```bash
node run_demo.js
```

The demo:
- Creates jobs with different outcomes (success, retry, failure)
- Shows exponential backoff in action
- Demonstrates DLQ functionality
- Displays job state transitions

## Architecture

### File Structure

```
queuectl-nodejs/
├── queuectl.js       # Main CLI entry point
├── database.js       # SQLite database operations
├── config.js         # Configuration management
├── worker.js         # Job execution and worker loop
├── commands.js       # CLI command handlers
├── enqueue.js        # Helper script for job submission
├── run_tests.js      # Automated test suite
├── run_demo.js       # Feature demonstration
├── package.json      # Project metadata
└── README.md         # Documentation
```

### Data Storage

- **Database**: `~/.queuectl/jobs.db` (SQLite)
- **Configuration**: `~/.queuectl/config.json`
- **Worker PIDs**: `~/.queuectl/workers.pid`

## Troubleshooting

**Workers not processing jobs?**
- Check if workers are running: `node queuectl.js status`
- Look for jobs stuck in `processing` state - workers may have crashed
- Restart workers: `node queuectl.js worker stop && node queuectl.js worker start --count 2`

**Jobs failing immediately?**
- Check the command syntax
- Test the command manually in terminal
- Verify file paths and permissions

**Database locked errors?**
- Stop all workers before running tests
- Close any other processes accessing the database

## Requirements

- Node.js 14.x or higher
- Windows, Linux, or macOS
- SQLite3 support

## License

ISC
