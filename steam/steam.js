const fs = require('node:fs');
const path = require('node:path');
const electron = require('electron');

const appId = Number(process.env.PELAGIC_STEAM_APPID || '480');
let client = null;
let isSteam = false;

if (appId > 0) {
  try {
    const steamworks = require('steamworks.js');
    client = steamworks.init(appId);
    isSteam = Boolean(client);
  } catch {
    client = null;
    isSteam = false;
  }
}

const cloudPath = path.join(electron.app.getPath('userData'), 'pelagic-cloud.json');
const cloud = new Map();

try {
  const raw = fs.readFileSync(cloudPath, 'utf8');
  const parsed = JSON.parse(raw);
  if (parsed && typeof parsed === 'object') {
    for (const [key, value] of Object.entries(parsed)) if (typeof value === 'string') cloud.set(key, value);
  }
} catch {
  void 0;
}

if (client && typeof client.cloud?.readFile === 'function') {
  for (const key of ['pelagic-achievements', 'pelagic-save']) {
    try {
      const value = client.cloud.readFile(key);
      if (typeof value === 'string') cloud.set(key, value);
    } catch {
      void 0;
    }
  }
}

function flushCloud() {
  try {
    const temp = `${cloudPath}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(Object.fromEntries(cloud)), 'utf8');
    fs.renameSync(temp, cloudPath);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  isSteam,
  platform: process.platform,
  info() {
    return { isSteam, platform: process.platform };
  },
  setAchievement(id) {
    if (!client || typeof id !== 'string') return false;
    try {
      client.achievement.activate(id);
      return true;
    } catch {
      return false;
    }
  },
  cloudRead(key) {
    return cloud.get(key) ?? null;
  },
  cloudWrite(key, value) {
    cloud.set(key, value);
    let synced = flushCloud();
    if (client && typeof client.cloud?.writeFile === 'function') {
      try {
        client.cloud.writeFile(key, value);
        synced = true;
      } catch {
        void 0;
      }
    }
    return synced;
  },
  richPresence(status) {
    if (!client || typeof client.player?.setRichPresence !== 'function') return;
    try {
      client.player.setRichPresence('status', status);
    } catch {
      void 0;
    }
  },
  shutdown() {
    flushCloud();
    if (client && typeof client.shutdown === 'function') {
      try {
        client.shutdown();
      } catch {
        void 0;
      }
    }
  },
};
