YAPIFY PRESENCE SERVER  (optional, free)
Lets Yapify users see the song you are playing on your profile. Everyone running Yapify needs the same two lines in
resources/app/config.json (you ship them in your zip):   "presenceUrl": "https://YOUR-WORKER.workers.dev",  "presenceKey": "any-secret-word"

SET IT UP (about 5 minutes, one time, you do this on cloudflare.com)
1. Make a free Cloudflare account. Go to Workers & Pages > Create > Create Worker. Name it e.g. yapify-presence, press Deploy.
2. Press Edit code, delete what is there, paste the whole of presence-worker.js, press Deploy.
3. Go to Storage & Databases > KV > Create a namespace (name: yapify-np).
4. Back in your Worker: Settings > Bindings > Add > KV namespace. Variable name must be exactly NP. Pick yapify-np. Save.
5. Same page: Settings > Variables and Secrets > Add. Name KEY, value = your secret word. Save and deploy.
6. Copy the Worker address (https://yapify-presence.YOURNAME.workers.dev) into config.json as presenceUrl, and the secret word as presenceKey.

NOTES
- Free Cloudflare KV allows about 1000 writes a day. One write happens per song change, so it fits a small group, not hundreds of users.
- The server cannot check who someone really is on Yapper, so a user could claim another person's name. The secret word only keeps strangers out.
- Sharing is OFF by default. Each person turns on "Show what I'm playing on my profile" in the Spotify plugin's settings.
