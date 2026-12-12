// Music library for Name That Intro.
// Songs are the host's own files, stored in this browser only (IndexedDB) and never uploaded.
(function () {
  const DB = 'acs-music', STORE = 'songs';
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
      const out = fn(s);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    }));
  }
  function readTags(file) {
    return new Promise(res => {
      if (!window.jsmediatags) return res({});
      try {
        window.jsmediatags.read(file, { onSuccess: r => res(r.tags || {}), onError: () => res({}) });
      } catch (e) { res({}); }
    });
  }
  function fromName(name) {
    const base = name.replace(/\.[^.]+$/, '').replace(/^\d+[\s.\-_]+/, '');
    const m = base.split(/\s+-\s+/);
    return m.length >= 2 ? { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() } : { artist: '', title: base.trim() };
  }
  const isAudio = f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|wav|flac)$/i.test(f.name);

  const urls = {}, previews = {};
  let audio = null, stopTimer = null, fadeTimer = null;

  window.Music = {
    async add(files) {
      let n = 0;
      for (const f of Array.from(files)) {
        if (!isAudio(f)) continue;
        const tags = await readTags(f), guess = fromName(f.name);
        const raw = tags.year || (tags.TDRC && tags.TDRC.data) || (tags.TYER && tags.TYER.data) || (tags.TDOR && tags.TDOR.data) || (tags['©day'] && tags['©day'].data) || '';
        const year = parseInt(String(raw).slice(0, 4), 10) || null;
        const rec = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
          name: f.name, title: (tags.title || guess.title || '').trim(), artist: (tags.artist || guess.artist || '').trim(),
          year, start: 0, use: true, blob: f
        };
        await tx('readwrite', s => s.put(rec)); n++;
      }
      return n;
    },
    async list() {
      const all = await tx('readonly', s => s.getAll());
      return (all || []).sort((a, b) => (a.artist + a.title).localeCompare(b.artist + b.title));
    },
    async update(id, patch) {
      const rec = await tx('readonly', s => s.get(id));
      if (!rec) return;
      Object.assign(rec, patch);
      await tx('readwrite', s => s.put(rec));
    },
    async remove(id) { this.stop(); await tx('readwrite', s => s.delete(id)); },
    url(rec) { if (!urls[rec.id]) urls[rec.id] = URL.createObjectURL(rec.blob); return urls[rec.id]; },
    // ---------- Deezer (30-second previews via /api/deezer) ----------
    async searchDeezer(q) {
      const r = await fetch('/api/deezer/search?q=' + encodeURIComponent(q), { cache: 'no-store' });
      if (!r.ok) throw new Error('search ' + r.status);
      return (await r.json()).results || [];
    },
    async deezerTrack(id) {
      const c = previews[id];
      if (c && Date.now() - c.t < 10 * 60 * 1000) return c.j;
      const r = await fetch('/api/deezer/track/' + encodeURIComponent(id), { cache: 'no-store' });
      if (!r.ok) throw new Error('track ' + r.status);
      const j = await r.json();
      previews[id] = { j, t: Date.now() };
      return j;
    },
    async addDeezer(item) {
      const all = await this.list();
      if (all.some(s => s.deezerId === item.id)) return false;
      let year = null;
      try { year = (await this.deezerTrack(item.id)).year || null; } catch (e) { }
      const rec = {
        id: 'dz' + item.id, deezerId: item.id, name: 'Deezer', title: item.title || '', artist: item.artist || '',
        year, start: 0, use: true
      };
      await tx('readwrite', s => s.put(rec));
      return true;
    },
    // Playlist file: Deezer songs and all edits (title, artist, year, start, ticked). Your own audio files can't go in it.
    async exportJSON() {
      const all = await this.list();
      return JSON.stringify({ app: 'advent-showdown', version: 1, saved: new Date().toISOString(),
        songs: all.filter(s => s.deezerId).map(s => ({ deezerId: s.deezerId, title: s.title, artist: s.artist, year: s.year, start: s.start || 0, use: !!s.use })) }, null, 1);
    },
    async importJSON(text) {
      const j = JSON.parse(text); if (!j || !Array.isArray(j.songs)) throw new Error('Not a playlist file');
      let n = 0;
      for (const x of j.songs) {
        const id = Number(x.deezerId); if (!id) continue;
        const rec = { id: 'dz' + id, deezerId: id, name: 'Deezer', title: String(x.title || ''), artist: String(x.artist || ''),
          year: parseInt(x.year, 10) || null, start: Math.max(0, parseFloat(x.start) || 0), use: x.use !== false };
        await tx('readwrite', st => st.put(rec)); n++;
      }
      return n;
    },
    async src(rec) {
      if (rec.deezerId) {
        const j = await this.deezerTrack(rec.deezerId);
        if (!j.preview) throw new Error('no preview');
        return j.preview;
      }
      return this.url(rec);
    },
    // Play `secs` seconds from `from`, with a short fade at the end. Resolves when playback starts.
    async play(rec, from, secs) { return this.playUrl(await this.src(rec), from, secs); },
    async playUrl(url, from, secs) {
      this.stop();
      audio = audio || new Audio();
      audio.src = url;
      audio.volume = 1;
      await new Promise((res, rej) => { if (audio.readyState >= 1) return res(); audio.onloadedmetadata = () => res(); audio.onerror = () => rej(new Error('load')); });
      audio.currentTime = Math.max(0, Math.min(from, (audio.duration || 9999) - 1));
      await audio.play();
      if (secs) {
        stopTimer = setTimeout(() => this.stop(true), secs * 1000);
      }
    },
    stop(fade) {
      clearTimeout(stopTimer); clearInterval(fadeTimer);
      if (!audio) return;
      if (fade && !audio.paused) {
        fadeTimer = setInterval(() => {
          audio.volume = Math.max(0, audio.volume - 0.2);
          if (audio.volume <= 0.01) { clearInterval(fadeTimer); audio.pause(); audio.volume = 1; }
        }, 40);
      } else { audio.pause(); }
    },
    duration() { return audio && isFinite(audio.duration) ? audio.duration : 0; },
    playing() { return !!audio && !audio.paused; }
  };
})();
