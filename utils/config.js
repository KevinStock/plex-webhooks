const fs = require('fs');
const path = require('path');

// Environment variables and the config.json settings they replace
const SETTINGS = {
  PLEX_ADDRESS: 'PLEXADDRESS',
  PLEX_TOKEN: 'PLEXTOKEN',
  LIFX_TOKEN: 'LIFXAUTH',
  DEVICE_PAIRS: 'DEVICE_PAIRS'
};

// Read NAME, or the file named by NAME_FILE (used for Docker secrets)
function readEnv(name, env) {
  const file = env[name + '_FILE'];
  if (file) {
    try {
      return fs.readFileSync(file, 'utf8').trim();
    } catch (err) {
      throw new Error(`Can't read ${name}_FILE (${file}): ${err.code}`);
    }
  }
  return (env[name] || '').trim();
}

// Read config.json if there is one. It's required only if PLEX_WEBHOOKS_CONFIG is set.
function readConfigFile(env) {
  const file = env.PLEX_WEBHOOKS_CONFIG || path.join(__dirname, '..', 'config.json');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT' && !env.PLEX_WEBHOOKS_CONFIG) return {};
    throw new Error(`Can't read the config file (${file}): ${err.code}`);
  }
  return parseJson(text, file);
}

// The parser's own message can quote the text, which may include a token, so don't repeat it
function parseJson(text, source) {
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`${source} isn't valid JSON`);
  }
}

// Load the settings. Environment variables take priority over config.json.
module.exports.loadConfig = (env = process.env) => {
  const config = { ...readConfigFile(env) };
  for (const [name, key] of Object.entries(SETTINGS)) {
    const value = readEnv(name, env);
    if (value) config[key] = name === 'DEVICE_PAIRS' ? parseJson(value, name) : value;
  }

  const missing = ['PLEX_ADDRESS', 'PLEX_TOKEN', 'LIFX_TOKEN'].filter(name => !config[SETTINGS[name]]);
  if (missing.length) throw new Error('Missing settings: ' + missing.join(', '));
  if (!/^https?:\/\//.test(config.PLEXADDRESS)) throw new Error('PLEX_ADDRESS must start with http:// or https://');
  config.PLEXADDRESS = config.PLEXADDRESS.replace(/\/+$/, '');

  config.DEVICE_PAIRS = config.DEVICE_PAIRS || {};
  const pairs = typeof config.DEVICE_PAIRS === 'object' ? Object.values(config.DEVICE_PAIRS) : [null];
  if (!pairs.every(pair => pair && pair.PlexDeviceUUID && pair.LifXGroup)) {
    throw new Error('Each device in DEVICE_PAIRS needs a PlexDeviceUUID and a LifXGroup');
  }
  return config;
};
