import React, { useState } from 'react';
import {
  Check,
  Coffee,
  Film,
  Flame,
  Gamepad2,
  Heart,
  Moon,
  Music,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useOSStore } from '../../store/useOSStore';
import { LiquidSlider, LiquidToggle } from '../ui/LiquidControls';
import type { Mood, MoodAction } from '../../types/os';

const ACCENTS = ['#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fb923c', '#fbbf24', '#34d399', '#2dd4bf'];

export const MOOD_ICONS: { id: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> }[] = [
  { id: 'sparkles', icon: Sparkles },
  { id: 'flame', icon: Flame },
  { id: 'film', icon: Film },
  { id: 'moon', icon: Moon },
  { id: 'music', icon: Music },
  { id: 'sun', icon: Sun },
  { id: 'coffee', icon: Coffee },
  { id: 'gamepad', icon: Gamepad2 },
  { id: 'heart', icon: Heart },
  { id: 'zap', icon: Zap }
];

export function getMoodIconComponent(iconId: string) {
  return MOOD_ICONS.find((i) => i.id === iconId)?.icon || Sparkles;
}

export const MoodsModal: React.FC<{ editMood?: Mood | null; onClose: () => void }> = ({ editMood = null, onClose }) => {
  const { moods, devices, rooms, addMood, updateMood, deleteMood, activateMood } = useOSStore();

  const [editingId, setEditingId] = useState<string | null>(editMood?.id || null);
  const [name, setName] = useState(editMood?.name || '');
  const [icon, setIcon] = useState(editMood?.icon || 'sparkles');
  const [accent, setAccent] = useState(editMood?.accent || '#38bdf8');
  const [applyScreenBrightness, setApplyScreenBrightness] = useState(Boolean(editMood?.brightness !== undefined));
  const [screenBrightness, setScreenBrightness] = useState(editMood?.brightness ?? 85);

  const [draftActions, setDraftActions] = useState<Record<string, MoodAction>>(() => {
    const map: Record<string, MoodAction> = {};
    if (editMood) {
      for (const a of editMood.actions) {
        map[a.deviceId] = { ...a };
      }
    } else {
      for (const d of devices) {
        map[d.id] = {
          deviceId: d.id,
          isOn: d.isOn,
          brightness: d.brightness,
          color: d.color,
          positionPct: d.positionPct,
          targetTemp: d.targetTemp
        };
      }
    }
    return map;
  });

  const loadForEdit = (m: Mood) => {
    setEditingId(m.id);
    setName(m.name);
    setIcon(m.icon);
    setAccent(m.accent);
    setApplyScreenBrightness(m.brightness !== undefined);
    setScreenBrightness(m.brightness ?? 85);
    const map: Record<string, MoodAction> = {};
    for (const a of m.actions) {
      map[a.deviceId] = { ...a };
    }
    setDraftActions(map);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setIcon('sparkles');
    setAccent('#38bdf8');
    setApplyScreenBrightness(false);
    const map: Record<string, MoodAction> = {};
    for (const d of devices) {
      map[d.id] = {
        deviceId: d.id,
        isOn: d.isOn,
        brightness: d.brightness,
        color: d.color,
        positionPct: d.positionPct,
        targetTemp: d.targetTemp
      };
    }
    setDraftActions(map);
  };

  const toggleIncludeDevice = (devId: string) => {
    setDraftActions((prev) => {
      const next = { ...prev };
      if (next[devId]) {
        delete next[devId];
      } else {
        const d = devices.find((x) => x.id === devId);
        if (d) {
          next[devId] = {
            deviceId: d.id,
            isOn: true,
            brightness: d.brightness,
            color: accent,
            positionPct: d.positionPct ?? 100,
            targetTemp: d.targetTemp
          };
        }
      }
      return next;
    });
  };

  const patchAction = (devId: string, patch: Partial<MoodAction>) => {
    setDraftActions((prev) => ({
      ...prev,
      [devId]: { ...prev[devId], ...patch }
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload: Omit<Mood, 'id'> = {
      name: name.trim(),
      icon,
      accent,
      brightness: applyScreenBrightness ? screenBrightness : undefined,
      actions: Object.values(draftActions)
    };
    if (editingId) {
      updateMood(editingId, payload);
    } else {
      addMood(payload);
    }
    resetForm();
  };

  return (
    <div className="nido-moods-modal fixed inset-0 z-[80] bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="liquid-glass-strong liquid-specular w-full max-w-2xl max-h-[90vh] overflow-y-auto no-scrollbar rounded-3xl p-5 sm:p-6 text-white space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-400/30 to-purple-500/30 border border-white/25 flex items-center justify-center">
              <Palette className="w-4 h-4 text-sky-200" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Mood Studio</h2>
              <p className="text-[11px] text-white/55">Eigene Smart-Home Lichtstimmungen & Szenen erstellen</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">
              {editingId ? 'Mood bearbeiten' : 'Neuen Mood erstellen'}
            </span>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-sky-300 hover:text-white"
              >
                + Neu anlegen
              </button>
            )}
          </div>

          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name für deinen Mood (z.B. Kino Abend, Cozy Licht, Fokus, Party)"
            className="w-full rounded-2xl bg-black/35 border border-white/18 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-300/60"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-white/65 mb-2">Symbol wählen</div>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_ICONS.map((item) => {
                  const Ic = item.icon;
                  const active = icon === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setIcon(item.id)}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center transition ${
                        active
                          ? 'bg-sky-400/30 border-sky-200/60 text-white shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                          : 'bg-white/6 border-white/12 text-white/65 hover:bg-white/14'
                      }`}
                    >
                      <Ic className="w-4 h-4" style={active ? { color: accent } : undefined} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-white/65 mb-2">Mood-Farbe & Glow</div>
              <div className="flex items-center gap-2 flex-wrap">
                {ACCENTS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setAccent(c)}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      accent === c ? 'border-white scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c, boxShadow: accent === c ? `0 0 16px ${c}` : undefined }}
                  />
                ))}
                <input
                  type="color"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  className="w-7 h-7 rounded-full bg-transparent border-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-white/75 font-medium">
                Geräte im Mood ({Object.keys(draftActions).length} ausgewählt)
              </span>
              {devices.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, MoodAction> = {};
                    for (const d of devices) {
                      next[d.id] = {
                        deviceId: d.id,
                        isOn: true,
                        brightness: d.brightness,
                        color: accent,
                        positionPct: d.positionPct,
                        targetTemp: d.targetTemp
                      };
                    }
                    setDraftActions(next);
                  }}
                  className="text-[11px] text-sky-300 hover:text-white"
                >
                  Mood-Farbe auf alle anwenden
                </button>
              )}
            </div>

            {devices.length === 0 ? (
              <div className="rounded-2xl bg-black/25 border border-white/10 p-3.5 text-white/55">
                Du kannst diesen Mood jetzt schon anlegen und später verbundene Lampen, Rollos oder Heizungen zuweisen.
              </div>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto no-scrollbar pr-1">
                {devices.map((dev) => {
                  const act = draftActions[dev.id];
                  const roomName = rooms.find((r) => r.id === dev.roomId)?.name || '';
                  return (
                    <div
                      key={dev.id}
                      className={`rounded-2xl border p-3 transition ${
                        act ? 'bg-white/10 border-sky-300/35' : 'bg-black/20 border-white/10 opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleIncludeDevice(dev.id)}
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                        >
                          <div
                            className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ${
                              act ? 'bg-sky-400 border-sky-200 text-slate-950' : 'border-white/25'
                            }`}
                          >
                            {act && <Check className="w-3.5 h-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{dev.name}</div>
                            <div className="text-[10px] text-white/50">{dev.brand} · {roomName}</div>
                          </div>
                        </button>

                        {act && (
                          <div className="flex items-center gap-2 shrink-0">
                            {dev.category === 'light' && (
                              <input
                                type="color"
                                value={act.color || dev.color}
                                onChange={(e) => patchAction(dev.id, { color: e.target.value, isOn: true })}
                                className="w-6 h-6 rounded-full bg-transparent border-0 cursor-pointer"
                              />
                            )}
                            <LiquidToggle
                              checked={act.isOn}
                              onChange={(v) => patchAction(dev.id, { isOn: v })}
                            />
                          </div>
                        )}
                      </div>

                      {act && act.isOn && dev.category === 'light' && (
                        <div className="mt-2.5">
                          <LiquidSlider
                            label="Helligkeit"
                            value={act.brightness ?? 80}
                            min={1}
                            max={100}
                            onChange={(v) => patchAction(dev.id, { brightness: v })}
                            accent={act.color || accent}
                          />
                        </div>
                      )}

                      {act && dev.category === 'blinds' && (
                        <div className="mt-2.5">
                          <LiquidSlider
                            label="Rollo Position"
                            value={act.positionPct ?? 50}
                            min={0}
                            max={100}
                            onChange={(v) => patchAction(dev.id, { positionPct: v, isOn: v > 0 })}
                            accent={accent}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-1 border-t border-white/10 space-y-2.5">
            <LiquidToggle
              checked={applyScreenBrightness}
              onChange={setApplyScreenBrightness}
              label="Tablet-Displayhelligkeit beim Aktivieren mit anpassen"
            />
            {applyScreenBrightness && (
              <LiquidSlider
                label="Display-Helligkeit"
                value={screenBrightness}
                min={10}
                max={100}
                onChange={setScreenBrightness}
                accent={accent}
              />
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl bg-white/8 hover:bg-white/15 text-xs"
            >
              Schließen
            </button>
            <button
              type="submit"
              className="liquid-btn-primary px-5 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5 active:scale-95"
            >
              <Plus className="w-4 h-4" /> {editingId ? 'Änderungen speichern' : 'Mood speichern'}
            </button>
          </div>
        </form>

        {moods.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs uppercase tracking-widest text-white/55 font-medium">Deine Moods ({moods.length})</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {moods.map((m) => {
                const Ic = getMoodIconComponent(m.icon);
                return (
                  <div
                    key={m.id}
                    className="liquid-glass rounded-2xl p-3 flex items-center justify-between gap-2"
                  >
                    <button
                      onClick={() => {
                        activateMood(m.id);
                        onClose();
                      }}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                    >
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/25 shrink-0"
                        style={{ backgroundColor: `${m.accent}30` }}
                      >
                        <Ic className="w-4 h-4" style={{ color: m.accent }} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{m.name}</div>
                        <div className="text-[10px] text-white/55">
                          {m.actions.length} Geräte verknüpft
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => loadForEdit(m)}
                        className="p-2 rounded-xl bg-white/8 hover:bg-white/16 text-white/75"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteMood(m.id)}
                        className="p-2 rounded-xl bg-white/8 hover:bg-rose-500/30 text-white/55 hover:text-rose-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
