// Saves careers in the browser (localStorage).
window.CG = window.CG || {};

CG.Storage = (function () {
  const KEY = "collegegame.careers.v2";

  function readAll() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  function writeAll(saves) {
    try {
      localStorage.setItem(KEY, JSON.stringify(saves));
    } catch (e) {
      console.warn("Could not save career", e);
    }
  }

  return {
    list() {
      return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
    },
    latest() {
      return this.list().find((s) => !s.career.finished) || this.list()[0] || null;
    },
    get(id) {
      return readAll().find((s) => s.id === id) || null;
    },
    save(career) {
      const saves = readAll();
      const now = Date.now();
      let entry = saves.find((s) => s.id === career.saveId);
      if (!entry) {
        entry = { id: "save_" + now.toString(36) + Math.random().toString(36).slice(2, 6), createdAt: now };
        saves.push(entry);
        career.saveId = entry.id;
      }
      entry.updatedAt = now;
      entry.career = career;
      writeAll(saves);
      return entry;
    },
    remove(id) {
      writeAll(readAll().filter((s) => s.id !== id));
    }
  };
})();
