// Saves careers in the browser (localStorage).
window.CG = window.CG || {};

CG.Storage = (function () {
  const KEY = "collegegame.saves.v1";

  function readAll() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  function writeAll(saves) {
    localStorage.setItem(KEY, JSON.stringify(saves));
  }

  return {
    list() {
      return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
    },
    latest() {
      return this.list()[0] || null;
    },
    get(id) {
      return readAll().find((s) => s.id === id) || null;
    },
    save(player) {
      const saves = readAll();
      const now = Date.now();
      let entry = saves.find((s) => s.id === player.saveId);
      if (!entry) {
        entry = { id: "save_" + now.toString(36) + Math.random().toString(36).slice(2, 6), createdAt: now };
        saves.push(entry);
        player.saveId = entry.id;
      }
      entry.updatedAt = now;
      entry.player = JSON.parse(JSON.stringify(player));
      writeAll(saves);
      return entry;
    },
    remove(id) {
      writeAll(readAll().filter((s) => s.id !== id));
    }
  };
})();
