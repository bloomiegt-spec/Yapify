
'use strict';

const fs = require('fs');
const path = require('path');
const { safeStorage, net } = require('electron');

const DEFAULT = {
  badges: {
    owner: {
      label: 'Owner',
      desc: 'Yapify owner',
      icon: 'https://i.ibb.co/ymzLb43W/change-the-black-crown-Photoroom.png'
    },
    verified: {
      label: 'Yapify Verified',
      desc: 'Verified Yapify user',
      icon: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org/2000/svg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20fill%3D%22%23ff6b9d%22%20d%3D%22M12%201.5l2.6%201.9%203.2-.2%201%203.1%202.6%201.9-1%203.1%201%203.1-2.6%201.9-1%203.1-3.2-.2L12%2022.5l-2.6-1.9-3.2.2-1-3.1L2.6%2015.8l1-3.1-1-3.1%202.6-1.9%201-3.1%203.2.2z%22%2F%3E%3Cpath%20d%3D%22M8%2012.2l2.8%202.8%205.2-5.6%22%20stroke%3D%22%23fff%22%20stroke-width%3D%222.2%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E'
    },
    tester: {
      label: 'Beta Tester',
      desc: 'Yapify beta tester',
      icon: 'https://user59473.na.imgto.link/public/20261229/f36e971c23347276c7ba9517-images-1-photoroom.avif?__imgto_raw=1'
    },
    developer: {
      label: 'Developer',
      desc: 'Yapify Developer',
      icon: 'https://user59473.na.imgto.link/public/20261229/0ab884edb5f83b577b003b95-image-photoroom-2.avif?__imgto_raw=1'
    },
    staff: {
      label: 'Staff',
      desc: 'Staff for Yapify!',
      icon: 'https://i.ibb.co/dvxmGF0/homeworkdirartifactsyapify-moderator-icon.png'
    },
    ts: {
      label: 'Trial Staff',
      desc: 'Trial staff for Yapify!',
      icon: 'https://i.ibb.co/J8ZgcmL/homeworkdirartifactsyapify-trial-mod-icon.png'
    },
    goated: {
      label: 'Goated Person',
      desc: 'A badge for people who deserve glaze',
      icon: 'https://user59473.na.imgto.link/public/20270102/2905ef5cda74f3aee5d47ab0-simple-flat-vector-icon-photoroom.avif?__imgto_raw=1'
    }
  },
  users: {
    karkmus: ['owner', 'developer', 'verified'],
    greninjite: ['tester', 'staff'],
    vxl: ['tester'],
    horns: ['tester'],
    frejablehhh: ['tester'],
    eus: ['ts'],
    nyu: ['ts', 'goated'],
    hoes: ['ts'],
    wie: ['ts'],
    mikaila: ['ts']
  }
};

function clean(data) {
  if (!data || typeof data !== 'object') {
    return JSON.parse(JSON.stringify(DEFAULT));
  }

  const out = { badges: {}, users: {} };

  for (const [id, badge] of Object.entries(data.badges || {})) {
    if (!/^[\w-]{1,32}$/.test(id) || !badge || typeof badge !== 'object') {
      continue;
    }

    const icon = String(badge.icon || '');

    out.badges[id] = {
      label: String(badge.label || id).slice(0, 40),
      desc: String(badge.desc || '').slice(0, 80),
      icon: /^(https:\/\/|data:image\/)/.test(icon) ? icon : ''
    };
  }

  for (const [username, ids] of Object.entries(data.users || {})) {
    const name = String(username)
      .trim()
      .toLowerCase()
      .replace(/^@/, '')
      .slice(0, 40);

    if (name && Array.isArray(ids)) {
      out.users[name] = ids
        .map(String)
        .filter((id) => Object.prototype.hasOwnProperty.call(out.badges, id));
    }
  }

  return out;
}

exports.register = function register({ ipcMain, dataDir, configDir, trusted }) {
  const draftFile = path.join(dataDir, 'badges-draft.json');
  const cacheFile = path.join(dataDir, 'badges-cache.json');
  const iconFile = path.join(dataDir, 'badges-icons.json');
  const tokenFile = path.join(dataDir, 'badges-token.bin');

  const readJson = (file) => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (_) {
      return null;
    }
  };

  const cfg = () => readJson(path.join(configDir, 'config.json')) || {};

  const repoInfo = () => {
    const config = cfg();
    const valid = /^[\w.-]+\/[\w.-]+$/.test(config.badgesRepo || '');

    return valid
      ? {
          repo: config.badgesRepo,
          branch: config.badgesBranch || 'main'
        }
      : null;
  };

  const remoteUrl = () => {
    const config = cfg();
    const repo = repoInfo();

    if (repo) {
      return `https://raw.githubusercontent.com/${repo.repo}/${repo.branch}/badges.json`;
    }

    return /^https:\/\//.test(config.badgesUrl || '')
      ? config.badgesUrl
      : '';
  };

  let refreshPromise = null;

  async function refresh() {
    if (refreshPromise) return refreshPromise;

    refreshPromise = (async () => {
      const url = remoteUrl();

      if (!url) return false;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      try {
        const separator = url.includes('?') ? '&' : '?';

        const response = await net.fetch(
          url + separator + 't=' + Date.now(),
          {
            cache: 'no-store',
            signal: controller.signal
          }
        );

        if (!response.ok) {
          console.warn('[Yapify] Badge fetch failed:', response.status);
          return false;
        }

        const json = await response.json();

        if (
          !json ||
          typeof json !== 'object' ||
          !json.badges ||
          typeof json.badges !== 'object' ||
          !json.users ||
          typeof json.users !== 'object'
        ) {
          console.warn('[Yapify] Invalid remote badges.json');
          return false;
        }

        const cleaned = clean(json);

        fs.writeFileSync(cacheFile, JSON.stringify(cleaned));

        console.log(
          '[Yapify] Updated remote badges:',
          Object.keys(cleaned.badges).length,
          'badges,',
          Object.keys(cleaned.users).length,
          'users'
        );

        return true;
      } catch (error) {
        console.warn('[Yapify] Badge refresh failed:', error.message || error);
        return false;
      } finally {
        clearTimeout(timeout);
      }
    })();

    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
    }
  }

  async function inlineIcons(data) {
    const cache = readJson(iconFile) || {};
    let changed = false;

    for (const badge of Object.values(data.badges)) {
      if (!badge.icon.startsWith('https://')) continue;

      if (!cache[badge.icon]) {
        try {
          const response = await net.fetch(badge.icon);

          if (!response.ok) continue;

          const buffer = Buffer.from(await response.arrayBuffer());

          if (buffer.length < 1500000) {
            const type = (
              response.headers.get('content-type') || 'image/png'
            ).split(';')[0];

            cache[badge.icon] =
              'data:' + type + ';base64,' + buffer.toString('base64');

            changed = true;
          }
        } catch (_) {

        }
      }

      if (cache[badge.icon]) {
        badge.src = cache[badge.icon];
      }
    }

    if (changed) {
      try {
        fs.writeFileSync(iconFile, JSON.stringify(cache));
      } catch (_) {

      }
    }

    return data;
  }

  const getToken = () => {
    try {
      return safeStorage.decryptString(fs.readFileSync(tokenFile));
    } catch (_) {
      return '';
    }
  };

  ipcMain.handle('yapify:badges-get', async (event) => {
    if (!trusted(event)) return null;

    await refresh();

    const publicData = clean(readJson(cacheFile) || DEFAULT);

    const localDraft = readJson(draftFile);
    const editorData = localDraft ? clean(localDraft) : publicData;

    return {
      data: await inlineIcons(editorData),
      publicData: await inlineIcons(
        JSON.parse(JSON.stringify(publicData))
      ),
      draft: !!localDraft,
      canPublish: !!repoInfo(),
      hasToken: !!getToken()
    };
  });

  ipcMain.handle('yapify:badges-save', (event, data) => {
    if (!trusted(event)) return false;

    try {
      fs.writeFileSync(draftFile, JSON.stringify(clean(data)));
      return true;
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('yapify:badges-discard', (event) => {
    if (!trusted(event)) return false;

    try {
      fs.unlinkSync(draftFile);
    } catch (_) {

    }

    return true;
  });

  ipcMain.handle('yapify:badges-token', (event, token) => {
    if (!trusted(event)) return false;
    if (!safeStorage.isEncryptionAvailable()) return false;

    token = String(token || '').trim();

    if (!token) {
      try {
        fs.unlinkSync(tokenFile);
      } catch (_) {

      }

      return true;
    }

    try {
      fs.writeFileSync(tokenFile, safeStorage.encryptString(token));
      return true;
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('yapify:badges-publish', async (event, data) => {
    if (!trusted(event)) {
      return { ok: false, error: 'untrusted' };
    }

    const repo = repoInfo();
    const token = getToken();

    if (!repo) {
      return {
        ok: false,
        error: 'Set "badgesRepo" (owner/repo) in config.json first.'
      };
    }

    if (!token) {
      return {
        ok: false,
        error: 'Set your GitHub token first (needs Contents: write on that repo).'
      };
    }

    const cleaned = clean(data);
    const api = `https://api.github.com/repos/${repo.repo}/contents/badges.json`;

    const headers = {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'Yapify'
    };

    try {
      let sha;

      const current = await net.fetch(
        api + '?ref=' + encodeURIComponent(repo.branch),
        { headers }
      );

      if (current.ok) {
        sha = (await current.json()).sha;
      } else if (current.status !== 404) {
        return { ok: false, error: 'GitHub ' + current.status };
      }

      const response = await net.fetch(api, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: 'Update badges',
          branch: repo.branch,
          sha,
          content: Buffer.from(
            JSON.stringify(cleaned, null, 2)
          ).toString('base64')
        })
      });

      if (!response.ok) {
        return {
          ok: false,
          error:
            'GitHub ' + response.status +
            (
              response.status === 401 ||
              response.status === 403 ||
              response.status === 404
                ? ' (token or permissions)'
                : ''
            )
        };
      }

      fs.writeFileSync(cacheFile, JSON.stringify(cleaned));

      try {
        fs.unlinkSync(draftFile);
      } catch (_) {

      }

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: String(error.message || error)
      };
    }
  });
};
