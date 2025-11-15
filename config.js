const fs = require('fs');
const path = require('path');
const os = require('os');

const homeDir = os.homedir();
const configDir = path.join(homeDir, '.queuectl');
const configPath = path.join(configDir, 'config.json');

function loadConfig() {
    const defaults = {
        max_retries: 3,
        backoff_base: 2
    };
    
    if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
    }
    
    if (fs.existsSync(configPath)) {
        try {
            const data = fs.readFileSync(configPath, 'utf8');
            return { ...defaults, ...JSON.parse(data) };
        } catch (err) {
            return defaults;
        }
    }
    
    return defaults;
}

function saveConfig(config) {
    if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
    }
    
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
}

function calculateBackoff(attempts) {
    const config = loadConfig();
    return Math.pow(config.backoff_base, attempts);
}

module.exports = { loadConfig, saveConfig, calculateBackoff };
