'use strict';
const { spawn, execFile } = require('child_process');
const { app, net } = require('electron');

const KEYS = { playpause: 0xB3, next: 0xB0, prev: 0xB1 };
const WATCHER = String.raw`
$ErrorActionPreference='SilentlyContinue'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$null=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + "`" + String.raw`1'})[0]
function Await($op,$type){$t=$asTask.MakeGenericMethod($type).Invoke($null,@($op));$null=$t.Wait(5000);$t.Result}
$mgr=Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastKey=''; $burst=0; $haveArt=$false
while($true){
  $out=@{running=$false}
  try{
    $s=$mgr.GetSessions()|Where-Object{$_.SourceAppUserModelId -like '*Spotify*'}|Select-Object -First 1
    if($s){
      $p=Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $tl=$s.GetTimelineProperties(); $pb=$s.GetPlaybackInfo()
      $key=($p.Artist+'|'+$p.Title+'|'+$p.AlbumTitle)
      $out=@{running=$true;playing=([int]$pb.PlaybackStatus -eq 4);title=$p.Title;artist=$p.Artist;album=$p.AlbumTitle;pos=[math]::Round($tl.Position.TotalSeconds,1);end=[math]::Round($tl.EndTime.TotalSeconds,1);updated=[int64]$tl.LastUpdatedTime.ToUnixTimeMilliseconds();key=$key}
      if($key -ne $lastKey){ $lastKey=$key; $burst=5; $haveArt=$false }
      if($burst -gt 0 -or -not $haveArt){
        try{
          $st=Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
          $ms=New-Object System.IO.MemoryStream
          $rs=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st); $rs.CopyTo($ms)
          if($ms.Length -gt 0){ $out.art='data:image/jpeg;base64,'+[Convert]::ToBase64String($ms.ToArray()); $haveArt=$true }
        }catch{}
        if($burst -gt 0){ $burst-- }
      }
    }
  }catch{}
  [Console]::Out.WriteLine(($out|ConvertTo-Json -Compress)); [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1000
}`;

const looked = new Set();
let lookedArt = {};
async function findArt(key, artist, title) {
  if (looked.has(key)) return;
  looked.add(key);
  try {
    const q = encodeURIComponent((artist + ' ' + title).slice(0, 120));
    const res = await net.fetch('https://itunes.apple.com/search?media=music&entity=song&limit=1&term=' + q);
    if (!res.ok) return;
    const hit = ((await res.json()).results || [])[0];
    const small = hit && hit.artworkUrl100; if (!small || !/^https:\/\//.test(small)) return;
    const img = await net.fetch(small.replace('100x100bb', '300x300bb'));
    if (!img.ok) return;
    const buf2 = Buffer.from(await img.arrayBuffer());
    if (buf2.length > 0 && buf2.length < 800000) lookedArt = { [key]: 'data:image/jpeg;base64,' + buf2.toString('base64') };
  } catch (_) { /* offline: try again next song */ looked.delete(key); }
}
let ps = null, buf = '', state = { running: false }, art = {}, users = 0;

const MAC_SCRIPT = [
  'if application "Spotify" is running then',
  '  tell application "Spotify"',
  '    set sep to (ASCII character 30)',
  '    set ps to (player state as text)',
  '    if ps is "stopped" then return "S"',
  '    set trk to current track',
  '    return ps & sep & (name of trk) & sep & (artist of trk) & sep & (album of trk) & sep & (player position as text) & sep & ((duration of trk) as text) & sep & (artwork url of trk)',
  '  end tell',
  'else',
  '  return "N"',
  'end if',
].join('\n');
function readMac(out) {
  const t = String(out || '').replace(/\r?\n$/, '');
  if (!t || t === 'N') return { running: false };
  if (t === 'S') return { running: true, playing: false, title: '', artist: '' };
  const p = t.split('\x1e'); if (p.length < 6) return { running: true, playing: false, title: '', artist: '' };
  const num = (x) => parseFloat(String(x).replace(',', '.')) || 0, dur = num(p[5]);
  return { running: true, playing: p[0] === 'playing', title: p[1], artist: p[2], album: p[3], pos: num(p[4]), end: dur > 5000 ? dur / 1000 : dur, updated: Date.now(), key: p[2] + '|' + p[1] + '|' + p[3], artUrl: p[6] || '' };
}
const macArtTried = new Set();
async function artMac(key, url) {
  if (!url || macArtTried.has(key) || !/^https:\/\//.test(url)) return;
  macArtTried.add(key);
  try { const r = await net.fetch(url); if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length && b.length < 900000) art = { [key]: 'data:image/jpeg;base64,' + b.toString('base64') }; } } catch (_) { macArtTried.delete(key); }
}
let macTimer = null, macBusy = false;
function pollMac() {
  if (macBusy) return; macBusy = true;
  execFile('osascript', ['-e', MAC_SCRIPT], { timeout: 3500 }, (err, out) => {
    macBusy = false; if (err) { state = { running: false }; return; }
    const st = readMac(out); state = st; if (st.key && st.artUrl) artMac(st.key, st.artUrl);
  });
}
const keyMac = (action) => new Promise((resolve) => {
  const cmd = { playpause: 'playpause', next: 'next track', prev: 'previous track' }[action]; if (!cmd) return resolve(false);
  execFile('osascript', ['-e', 'tell application "Spotify" to ' + cmd], { timeout: 4000 }, (err) => resolve(!err));
});
exports._parseMac = readMac;

function start() {
  if (process.platform === 'darwin') { if (!macTimer) { macTimer = setInterval(pollMac, 1000); pollMac(); } return; }
  if (ps || process.platform !== 'win32') return;
  ps = spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(WATCHER, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  ps.stdout.setEncoding('utf8');
  ps.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/^\uFEFF/, '').trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      try { const j = JSON.parse(line); if (j.art && j.key) { art = { [j.key]: j.art }; } delete j.art; state = j; } catch (_) { /* partial line */ }
    }
  });
  ps.on('exit', () => { ps = null; });
}
function stop() { if (macTimer) { clearInterval(macTimer); macTimer = null; } if (ps) { try { ps.kill(); } catch (_) { /* already gone */ } ps = null; } }

const lyricsCache = new Map();
const parseLrc = (t) => {
  const out = [];
  String(t || '').split(/\r?\n/).forEach((l) => {
    const m = /^((?:\[\d+:\d+(?:\.\d+)?\])+)\s*(.*)$/.exec(l); if (!m) return;
    (m[1].match(/\[(\d+):(\d+(?:\.\d+)?)\]/g) || []).forEach((tag) => { const x = /\[(\d+):(\d+(?:\.\d+)?)\]/.exec(tag); out.push({ t: Number(x[1]) * 60 + Number(x[2]), text: m[2] }); });
  });
  return out.sort((a, b) => a.t - b.t);
};
async function getLyrics(artist, title, album, dur) {
  const key = (artist + '|' + title).toLowerCase();
  if (lyricsCache.has(key)) return lyricsCache.get(key);
  const headers = { 'User-Agent': 'Yapify lyrics window' };
  const q = new URLSearchParams({ artist_name: String(artist).slice(0, 120), track_name: String(title).slice(0, 160) });
  if (album) q.set('album_name', String(album).slice(0, 160));
  if (dur > 0) q.set('duration', String(Math.round(dur)));
  try {
    let j = null;
    const r = await net.fetch('https://lrclib.net/api/get?' + q, { headers });
    if (r.ok) j = await r.json();
    if (!j || !j.syncedLyrics) {
      const s2 = await net.fetch('https://lrclib.net/api/search?q=' + encodeURIComponent((artist + ' ' + title).slice(0, 200)), { headers });
      if (s2.ok) { const arr = await s2.json(); const pick = Array.isArray(arr) ? (arr.find((x) => x && x.syncedLyrics) || null) : null; if (pick) j = pick; else if (!j && Array.isArray(arr)) j = arr[0] || null; }
    }
    const out = j ? { synced: parseLrc(j.syncedLyrics), plain: String(j.plainLyrics || '') } : { synced: [], plain: '' };
    if (lyricsCache.size > 60) lyricsCache.clear();
    lyricsCache.set(key, out);
    return out;
  } catch (_) { return { error: true }; }
}

exports.register = function register({ ipcMain, trusted }) {
  app.on('before-quit', stop);
  ipcMain.handle('yapify:media-start', (e) => { if (!trusted(e)) return false; users++; start(); return process.platform === 'win32' || process.platform === 'darwin'; });
  ipcMain.handle('yapify:media-stop', (e) => { if (!trusted(e)) return false; users = Math.max(0, users - 1); if (!users) stop(); return true; });
  ipcMain.handle('yapify:media-now', (e, knownKey, lookup) => {
    if (!trusted(e)) return null;
    if (process.platform !== 'win32' && process.platform !== 'darwin') return { running: false, unsupported: true };
    start();
    const out = { ...state };
    const have = art[state.key] || lookedArt[state.key];
    out.artId = have ? state.key + '#' + have.length : '';
    if (have && out.artId !== knownKey) out.art = have;
    else if (state.key && !have && lookup && state.title) findArt(state.key, state.artist || '', state.title);
    return out;
  });
  ipcMain.handle('yapify:lyrics', (e, artist, title, album, dur) => (trusted(e) && title ? getLyrics(String(artist || ''), String(title), String(album || ''), Number(dur) || 0) : null));
  ipcMain.handle('yapify:media-key', (e, action) => new Promise((resolve) => {
    if (trusted(e) && process.platform === 'darwin') return keyMac(action).then(resolve);
    if (!trusted(e) || process.platform !== 'win32' || !(action in KEYS)) return resolve(false);
    const vk = KEYS[action];
    const script = 'Add-Type -MemberDefinition \'[DllImport("user32.dll")] public static extern void keybd_event(byte b,byte s,int f,int e);\' -Name K -Namespace W; [W.K]::keybd_event(' + vk + ',0,0,0); [W.K]::keybd_event(' + vk + ',0,2,0)';
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], { windowsHide: true, timeout: 8000 }, (err) => resolve(!err));
  }));
};
