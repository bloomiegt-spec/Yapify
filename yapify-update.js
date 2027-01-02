
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { app, net, shell } = require('electron');

const REPO = /^[\w.-]+\/[\w.-]+$/;

exports.register = function register({ ipcMain, trusted, configDir, version }) {
  let latest = null;

  function repoName() {
    try {
      return JSON.parse(
        fs.readFileSync(path.join(configDir, 'config.json'), 'utf8')
      ).updateRepo || '';
    } catch (_) {
      return '';
    }
  }

  function nums(v) {
    return String(v).split('.').map((x) => parseInt(x, 10) || 0);
  }

  function isNewer(a, b) {
    const x = nums(a);
    const y = nums(b);

    for (let i = 0; i < 3; i++) {
      if ((x[i] || 0) !== (y[i] || 0)) {
        return (x[i] || 0) > (y[i] || 0);
      }
    }

    return false;
  }

  async function checksum(rel, asset) {
    const checksumAsset = (rel.assets || []).find(
      (a) => a.name === asset.name + '.sha256'
    );

    if (checksumAsset) {
      try {
        const response = await net.fetch(checksumAsset.browser_download_url);

        if (!response.ok) return '';

        const content = await response.text();
        const match = /[0-9a-f]{64}/i.exec(content);

        if (match) return match[0].toLowerCase();
      } catch (_) {
        return '';
      }
    }

    const digest = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest || '');

    return digest ? digest[1].toLowerCase() : '';
  }

  function validDownloadUrl(url, repo) {
    try {
      const link = new URL(url);

      return (
        link.protocol === 'https:' &&
        link.hostname === 'github.com' &&
        link.pathname.startsWith('/' + repo + '/releases/download/')
      );
    } catch (_) {
      return false;
    }
  }

  ipcMain.handle('yapify:check-update', async (e) => {
    if (!trusted(e)) return null;

    latest = null;

    const repo = repoName();

    if (!REPO.test(repo)) {
      return { configured: false };
    }

    try {
      const response = await net.fetch(
        'https://api.github.com/repos/' + repo + '/releases/latest',
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'Yapify-Updater'
          }
        }
      );

      if (!response.ok) {
        return {
          configured: true,
          error: 'HTTP ' + response.status
        };
      }

      const release = await response.json();

      const tag = String(release.tag_name || '').replace(/^v/i, '');

      const page = /^https:\/\/github\.com\//.test(release.html_url || '')
        ? release.html_url
        : '';

      const installer = (release.assets || []).find((asset) =>
        /setup.*\.exe$/i.test(asset.name)
      );

      const sha = installer
        ? await checksum(release, installer)
        : '';

      latest = {
        repo,
        version: tag,
        page,
        url: installer ? installer.browser_download_url : '',
        sha
      };

      const available = isNewer(tag, version) && !!page;

      return {
        configured: true,
        available,
        version: tag,
        canInstall: !!(
          available &&
          app.isPackaged &&
          installer &&
          latest.url &&
          sha &&
          validDownloadUrl(latest.url, repo)
        )
      };

    } catch (err) {
      return {
        configured: true,
        error: String(err.message || err)
      };
    }
  });


  ipcMain.handle('yapify:open-update', (e) => {
    if (trusted(e) && latest && latest.page) {
      shell.openExternal(latest.page);
    }
  });

  ipcMain.handle('yapify:install-update', async (e) => {
    if (!trusted(e) || !latest) {
      return {
        ok: false,
        error: 'Check for updates first.'
      };
    }

    if (!app.isPackaged) {
      return {
        ok: false,
        error: 'Automatic updates are only available in installed builds.'
      };
    }

    if (!latest.url || !latest.sha) {
      return {
        ok: false,
        error: 'No verified Windows installer is available for this release.'
      };
    }

    if (!validDownloadUrl(latest.url, latest.repo)) {
      return {
        ok: false,
        error: 'The download link is not from your repository.'
      };
    }

    try {

      const response = await net.fetch(latest.url);

      if (!response.ok) {
        return {
          ok: false,
          error: 'Download failed (HTTP ' + response.status + ').'
        };
      }

      const data = Buffer.from(await response.arrayBuffer());

      if (data.length < 1024 * 1024 || data.length > 1024 * 1024 * 1024) {
        return {
          ok: false,
          error: 'The downloaded installer has an unexpected file size.'
        };
      }


      const actualHash = crypto
        .createHash('sha256')
        .update(data)
        .digest('hex');

      if (actualHash !== latest.sha) {
        return {
          ok: false,
          error: 'Checksum verification failed. The update was not installed.'
        };
      }

      const tempDir = app.getPath('temp');

      const installerPath = path.join(
        tempDir,
        'Yapify-Update.exe'
      );

      fs.writeFileSync(installerPath, data);


      const psQuote = (value) =>
        "'" + String(value).replace(/'/g, "''") + "'";

      const scriptPath = path.join(
        tempDir,
        'yapify-update.ps1'
      );

      const script = [
        '$ErrorActionPreference = "Stop"',
        'Start-Sleep -Seconds 2',
        '$installer = ' + psQuote(installerPath),
        '$process = Start-Process -FilePath $installer -ArgumentList "/S" -Wait -PassThru',
        'if ($process.ExitCode -eq 0) {',
        '  Remove-Item -LiteralPath $installer -Force -ErrorAction SilentlyContinue',
        '}',
        'Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue'
      ].join('\r\n');

      fs.writeFileSync(scriptPath, script, 'utf8');

      const updater = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          scriptPath
        ],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        }
      );

      updater.unref();

      setTimeout(() => {
        app.quit();
      }, 500);

      return {
        ok: true,
        message: 'Update downloaded and verified. Installing now.'
      };

    } catch (err) {
      return {
        ok: false,
        error: String(err.message || err)
      };
    }
  });
};
