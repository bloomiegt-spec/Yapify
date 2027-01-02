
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
      icon: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org/2000/svg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpolygon%20points%3D%2212.00%2C1.80%2014.17%2C3.89%2017.10%2C3.17%2017.94%2C6.06%2020.83%2C6.90%2020.11%2C9.83%2022.20%2C12.00%2020.11%2C14.17%2020.83%2C17.10%2017.94%2C17.94%2017.10%2C20.83%2014.17%2C20.11%2012.00%2C22.20%209.83%2C20.11%206.90%2C20.83%206.06%2C17.94%203.17%2C17.10%203.89%2C14.17%201.80%2C12.00%203.89%2C9.83%203.17%2C6.90%206.06%2C6.06%206.90%2C3.17%209.83%3.89%22%20fill%3D%22%23ff6b9d%22%20stroke%3D%22%23ff6b9d%22%20stroke-width%3D%221.6%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%222.4%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20d%3D%22M7.6%2012.3l3%203%206.2-6.6%22%2F%3E%3C%2Fsvg%3E'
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

function clean(d) {
  const out = { badges: {}, users: {} };

  if (!d || typeof d !== 'object') {
    return JSON.parse(JSON.stringify(DEFAULT));
  }

  for (const [id, b] of Object.entries(d.badges || {})) {
    if (!/^[\w-]{1,32}$/.test(id) || !b) continue;

    const icon = String(b.icon || '');

    out.badges[id] = {
      label: String(b.label || id).slice(0, 40),
      desc: String(b.desc || '').slice(0, 80),
      icon: /^(https:\/\/|data:image\/)/.test(icon) ? icon : ''
    };
  }

  for (const [u, ids] of Object.entries(d.users || {})) {
    const name = String(u)
      .trim()
      .toLowerCase()
      .replace(/^@/, '')
      .slice(0, 40);

    if (name && Array.isArray(ids)) {
      out.users[name] = ids
        .map(String)
        .filter((i) => Object.prototype.hasOwnProperty.call(out.badges, i));
    }
  }

  return out;
}

exports.register = function register({
  ipcMain,
  dataDir,
  configDir,
  trusted
}) {
  const draftFile = path.join(dataDir, 'badges-draft.json');
  const cacheFile = path.join(dataDir, 'badges-cache.json');
  const tokenFile = path.join(dataDir, 'badges-token.bin');
  const iconFile = path.join(dataDir, 'badges-icons.json');

  const readJson = (f) => {
    try {
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (_) {
      return null;
    }
  };

  const cfg = () =>
    readJson(path.join(configDir, 'config.json')) || {};

  const repoInfo = () => {
    const c = cfg();
    const ok = /^[\w.-]+\/[\w.-]+$/.test(c.badgesRepo || '');

    return ok
      ? {
          repo: c.badgesRepo,
          branch: c.badgesBranch || 'main'
        }
      : null;
  };

  const remoteUrl = () => {
    const c = cfg();
    const r = repoInfo();

    return r
      ? `https://raw.githubusercontent.com/${r.repo}/${r.branch}/badges.json`
      : (/^https:\/\//.test(c.badgesUrl || '') ? c.badgesUrl : '');
  };

  async function refresh() {
    const url = remoteUrl();

    if (!url) return false;

    try {
      const res = await net.fetch(
        url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(),
        { cache: 'no-store' }
      );

      if (!res.ok) {
        console.warn('[Yapify] Badge fetch failed:', res.status);
        return false;
      }

      const json = await res.json();

      if (
        !json ||
        typeof json !== 'object' ||
        !json.badges ||
        typeof json.users !== 'object'
      ) {
        console.warn('[Yapify] Invalid remote badges.json');
        return false;
      }

      fs.writeFileSync(cacheFile, JSON.stringify(clean(json)));

      console.log('[Yapify] Remote badges updated.');
      return true;
    } catch (error) {
      console.warn('[Yapify] Badge refresh failed:', error);
      return false;
    }
  }

  async function inlineIcons(d) {
    const cache = readJson(iconFile) || {};
    let changed = false;

    for (const b of Object.values(d.badges)) {
      if (!b.icon.startsWith('https://')) continue;

      if (!cache[b.icon]) {
        try {
          const res = await net.fetch(b.icon);

          if (!res.ok) continue;

          const buf = Buffer.from(await res.arrayBuffer());

          if (buf.length < 1500000) {
            cache[b.icon] =
              'data:' +
              ((res.headers.get('content-type') || 'image/png').split(';')[0]) +
              ';base64,' +
              buf.toString('base64');

            changed = true;
          }
        } catch (_) {
          // Offline: keep the original icon URL.
        }
      }

      if (cache[b.icon]) {
        b.src = cache[b.icon];
      }
    }

    if (changed) {
      try {
        fs.writeFileSync(iconFile, JSON.stringify(cache));
      } catch (_) {
        // Icon cache is optional.
      }
    }

    return d;
  }

  // The owner editor can still use its local draft.
  const effective = () =>
    clean(readJson(draftFile) || readJson(cacheFile) || DEFAULT);

  const getToken = () => {
    try {
      return safeStorage.decryptString(
        fs.readFileSync(tokenFile)
      );
    } catch (_) {
      return '';
    }
  };

  // Public badge data and owner-editor data are returned separately.
  ipcMain.handle('yapify:badges-get', async (e) => {
    if (!trusted(e)) return null;

    await Promise.race([
      refresh(),
      new Promise((resolve) => setTimeout(resolve, 4000))
    ]);

    const publicData = clean(
      readJson(cacheFile) || DEFAULT
    );

    const editorData = effective();

    return {
      data: await inlineIcons(editorData),
      publicData: await inlineIcons(
        JSON.parse(JSON.stringify(publicData))
      ),
      draft: !!readJson(draftFile),
      canPublish: !!repoInfo(),
      hasToken: !!getToken()
    };
  });

  ipcMain.handle('yapify:badges-save', (e, d) => {
    if (!trusted(e)) return false;

    try {
      fs.writeFileSync(
        draftFile,
        JSON.stringify(clean(d))
      );

      return true;
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('yapify:badges-discard', (e) => {
    if (!trusted(e)) return false;

    try {
      fs.unlinkSync(draftFile);
    } catch (_) {
      // No draft to discard.
    }

    return true;
  });

  ipcMain.handle('yapify:badges-token', (e, t) => {
    if (!trusted(e)) return false;
    if (!safeStorage.isEncryptionAvailable()) return false;

    t = String(t || '').trim();

    if (!t) {
      try {
        fs.unlinkSync(tokenFile);
      } catch (_) {
        // No saved token.
      }

      return true;
    }

    try {
      fs.writeFileSync(
        tokenFile,
        safeStorage.encryptString(t)
      );

      return true;
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('yapify:badges-publish', async (e, d) => {
    if (!trusted(e)) {
      return { ok: false, error: 'untrusted' };
    }

    const r = repoInfo();
    const token = getToken();

    if (!r) {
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

    const data = clean(d);
    const api =
      `https://api.github.com/repos/${r.repo}/contents/badges.json`;

    const headers = {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'Yapify'
    };

    try {
      let sha;

      const cur = await net.fetch(
        api + '?ref=' + encodeURIComponent(r.branch),
        { headers }
      );

      if (cur.ok) {
        sha = (await cur.json()).sha;
      } else if (cur.status !== 404) {
        return {
          ok: false,
          error: 'GitHub ' + cur.status
        };
      }

      const put = await net.fetch(api, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: 'Update badges',
          branch: r.branch,
          sha,
          content: Buffer.from(
            JSON.stringify(data, null, 2)
          ).toString('base64')
        })
      });

      if (!put.ok) {
        return {
          ok: false,
          error:
            'GitHub ' +
            put.status +
            (
              put.status === 401 ||
              put.status === 403 ||
              put.status === 404
                ? ' (token or permissions)'
                : ''
            )
        };
      }

      fs.writeFileSync(cacheFile, JSON.stringify(data));

      try {
        fs.unlinkSync(draftFile);
      } catch (_) {
        // No draft to remove.
      }

      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: String(err.message || err)
      };
    }
  });
};
