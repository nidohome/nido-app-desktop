import React, { useState } from 'react';
import { Battery, Cpu, History, KeyRound, Lock, LockOpen, Plus, Settings2, Shield, Trash2 } from 'lucide-react';
import { useOSStore } from '../../store/useOSStore';
import { HoldDoorButton } from '../common/HoldDoorButton';
import { AddDeviceModal } from '../modals/AddDeviceModal';
import { PinModal } from '../modals/PinModal';
import { LiquidToggle } from '../ui/LiquidControls';

export const DoorsPage: React.FC = () => {
  const { doors, doorLogs, triggerDoorAction, updateDoor, deleteDoor, settings, server, canManage } = useOSStore();
  const [showAddDoor, setShowAddDoor] = useState(false);
  const [configDoorId, setConfigDoorId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    doorId: string;
    action: 'unlock' | 'lock' | 'latch';
  } | null>(null);

  const requestAction = (doorId: string, action: 'unlock' | 'lock' | 'latch', requirePin: boolean) => {
    if (action !== 'lock' && (settings.doorPinEnabled || requirePin)) {
      setPendingAction({ doorId, action });
      return;
    }
    triggerDoorAction(doorId, action);
  };

  return (
    <div className="nido-doors-page space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white">Türen & Smart Locks</h1>
          <p className="text-xs text-white/60">Nuki, tedee, Aqara, Yale & Matter over Thread</p>
        </div>

        {canManage && <button
          onClick={() => setShowAddDoor(true)}
          className="liquid-btn-primary px-4 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5 active:scale-95"
        >
          <Plus className="w-4 h-4" /> Schloss / Matter verknüpfen
        </button>}
      </div>

      {doors.length === 0 ? (
        <div className="liquid-glass liquid-specular rounded-3xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 mx-auto flex items-center justify-center">
            <KeyRound className="w-6 h-6 text-sky-200" />
          </div>
          <div className="text-base font-semibold text-white">Noch kein Türschloss verbunden</div>
          <p className="text-xs text-white/60 max-w-md mx-auto">
            Koppeln per Matter-Code, lokaler Bridge-IP (Nuki / tedee) oder Bluetooth — nach dem Hinzufügen erscheint dein Schloss hier und auf dem Dashboard.
          </p>
          <button
            onClick={() => setShowAddDoor(true)}
            className="liquid-btn-primary px-5 py-2.5 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95"
          >
            <Plus className="w-4 h-4" /> Türschloss verbinden
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {doors.map((door) => {
            const editing = configDoorId === door.id;
            return (
              <div
                key={door.id}
                className="liquid-glass liquid-specular rounded-3xl p-5 space-y-4"
                style={{
                  borderColor: door.latchOpen
                    ? 'rgba(52, 211, 153, 0.65)'
                    : door.locked
                      ? 'color-mix(in srgb, var(--ink,#fff) 22%, transparent)'
                      : 'rgba(251, 191, 36, 0.55)'
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center border shrink-0 ${
                        door.latchOpen
                          ? 'bg-emerald-500/25 border-emerald-400/55 text-emerald-100'
                          : door.locked
                            ? 'bg-white/10 border-white/20 text-white'
                            : 'bg-amber-500/25 border-amber-400/55 text-amber-100'
                      }`}
                    >
                      {door.locked ? <Lock className="w-5 h-5" /> : <LockOpen className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg font-semibold text-white truncate">{door.name}</h3>
                        <span className="px-2 py-0.5 rounded-full bg-white/12 text-[10px] font-medium text-white/90">
                          {door.brand}
                        </span>
                        {door.matterSupported && (
                          <span className="px-2 py-0.5 rounded-full bg-white/12 text-[10px] text-sky-200 flex items-center gap-1">
                            <Cpu className="w-2.5 h-2.5" /> Matter
                          </span>
                        )}
                        {door.online === false && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 border border-rose-400/40 text-rose-200">
                          Offline
                        </span>
                      )}
                      </div>
                      <div className="text-xs text-white/60 flex items-center gap-2 mt-0.5 flex-wrap">
                        <span>{door.location}</span>
                        {door.batteryPct >= 0 && (
                          <span className="flex items-center gap-1 tabular-nums">
                            · <Battery className="w-3.5 h-3.5 text-emerald-300" /> {door.batteryPct} %
                          </span>
                        )}
                        {(door.requirePin || settings.doorPinEnabled) && (
                          <Shield className="w-3.5 h-3.5 text-sky-300 inline" />
                        )}
                      </div>
                    </div>
                  </div>

                  {!server && <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setConfigDoorId(editing ? null : door.id)}
                      className="p-2 rounded-xl bg-white/8 hover:bg-white/16 text-white/70 transition"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteDoor(door.id)}
                      className="p-2 rounded-xl bg-white/8 hover:bg-rose-500/30 text-white/50 hover:text-rose-200 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>}
                </div>

                {door.lastError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-200">
                    Befehl fehlgeschlagen: {door.lastError}
                  </div>
                )}

                {editing && (
                  <div className="rounded-2xl bg-black/30 border border-white/15 p-3 space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={door.ip || ''}
                        onChange={(e) => updateDoor(door.id, { ip: e.target.value })}
                        placeholder="Bridge / Lock IP"
                        className="rounded-xl bg-white/8 border border-white/15 px-3 py-2 text-white outline-none"
                      />
                      <input
                        value={door.token || ''}
                        onChange={(e) => updateDoor(door.id, { token: e.target.value })}
                        placeholder="API Token"
                        className="rounded-xl bg-white/8 border border-white/15 px-3 py-2 text-white outline-none"
                      />
                    </div>
                    <LiquidToggle
                      checked={door.autoLock}
                      onChange={(v) => updateDoor(door.id, { autoLock: v })}
                      label="Auto-Lock aktivieren"
                    />
                    <LiquidToggle
                      checked={door.requirePin}
                      onChange={(v) => updateDoor(door.id, { requirePin: v })}
                      label="PIN für dieses Schloss abfragen"
                    />
                  </div>
                )}

                <div className="space-y-2.5">
                  <HoldDoorButton
                    label="Tür öffnen (Falle ziehen)"
                    active={door.latchOpen}
                    onTrigger={() => requestAction(door.id, 'latch', door.requirePin)}
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => requestAction(door.id, 'unlock', door.requirePin)}
                      className={`py-2.5 rounded-2xl border text-xs font-medium transition ${
                        !door.locked
                          ? 'bg-amber-500/25 border-amber-400/55 text-amber-100'
                          : 'bg-white/8 hover:bg-white/16 border-white/15 text-white/90'
                      }`}
                    >
                      Entriegeln
                    </button>
                    <button
                      onClick={() => requestAction(door.id, 'lock', door.requirePin)}
                      className={`py-2.5 rounded-2xl border text-xs font-medium transition ${
                        door.locked
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100'
                          : 'bg-white/8 hover:bg-white/16 border-white/15 text-white/90'
                      }`}
                    >
                      Verriegeln
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {doorLogs.length > 0 && (
        <div className="liquid-glass rounded-3xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
            <History className="w-4 h-4 text-sky-200" /> Zugangsprotokoll
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto no-scrollbar">
            {doorLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs px-3 py-2 rounded-2xl bg-white/6 border border-white/10"
              >
                <span className="font-medium text-white/90">{log.doorName}</span>
                <span className="text-sky-200">
                  {log.action === 'latch'
                    ? 'Türfalle geöffnet'
                    : log.action === 'unlock'
                      ? 'Entriegelt'
                      : 'Verriegelt'}
                </span>
                <span className="text-white/50 tabular-nums">
                  {new Date(log.timestamp).toLocaleTimeString('de-DE', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showAddDoor && <AddDeviceModal initialMode="door" initialTab="catalog" onClose={() => setShowAddDoor(false)} />}
      {pendingAction && (
        <PinModal
          expectedPin={settings.doorPin}
          title="Tür-PIN bestätigen"
          onSuccess={() => {
            triggerDoorAction(pendingAction.doorId, pendingAction.action);
            setPendingAction(null);
          }}
          onClose={() => setPendingAction(null)}
        />
      )}
    </div>
  );
};
