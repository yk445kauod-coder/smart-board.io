/**
 * Playback state machine for the lesson timeline (play, pause, skip beat, restart, speed,
 * camera mode). Pure: the clock is a `tick` action with the elapsed milliseconds, so it can be
 * tested with fake timers. Time is in beat milliseconds at speed 1; speed scales the clock.
 */
export const SPEEDS = [0.75, 1, 1.5] as const;
export type Speed = (typeof SPEEDS)[number];
export type CameraMode = 'cinematic' | 'full';
export type PlayStatus = 'idle' | 'playing' | 'paused' | 'ended';

export interface PlayerState {
  status: PlayStatus;
  beat: number;
  elapsedMs: number;
  beatMs: number[];
  speed: Speed;
  camera: CameraMode;
}

export type PlayerAction =
  | { type: 'load'; beatMs: number[] }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'skip'; by: 1 | -1 }
  | { type: 'restart' }
  | { type: 'setSpeed'; speed: Speed }
  | { type: 'cycleSpeed' }
  | { type: 'setCamera'; mode: CameraMode }
  | { type: 'seek'; beat: number }
  | { type: 'end' }
  | { type: 'toggleCamera' }
  | { type: 'tick'; dtMs: number };

export const initialPlayer: PlayerState = {
  status: 'idle',
  beat: 0,
  elapsedMs: 0,
  beatMs: [],
  speed: 1,
  camera: 'cinematic',
};

export function nextSpeed(speed: Speed): Speed {
  const i = SPEEDS.indexOf(speed);
  return SPEEDS[(i + 1) % SPEEDS.length];
}

export function reducePlayer(s: PlayerState, a: PlayerAction): PlayerState {
  switch (a.type) {
    case 'load':
      return { ...s, beatMs: a.beatMs.map((ms) => Math.max(1, ms)), beat: 0, elapsedMs: 0, status: a.beatMs.length ? 'idle' : 'ended' };
    case 'play':
      if (s.beatMs.length === 0) return s;
      if (s.status === 'ended') return { ...s, status: 'playing', beat: 0, elapsedMs: 0 };
      return s.status === 'playing' ? s : { ...s, status: 'playing' };
    case 'pause':
      return s.status === 'playing' ? { ...s, status: 'paused' } : s;
    case 'toggle':
      return s.status === 'playing' ? reducePlayer(s, { type: 'pause' }) : reducePlayer(s, { type: 'play' });
    case 'skip': {
      const last = s.beatMs.length - 1;
      if (last < 0) return s;
      if (a.by > 0 && s.beat >= last) return { ...s, status: 'ended', elapsedMs: 0 };
      const beat = Math.min(last, Math.max(0, s.beat + a.by));
      const status = s.status === 'ended' ? 'paused' : s.status;
      return { ...s, beat, elapsedMs: 0, status };
    }
    case 'restart':
      return { ...s, beat: 0, elapsedMs: 0, status: s.beatMs.length ? 'playing' : 'idle' };
    case 'setSpeed':
      return { ...s, speed: a.speed };
    case 'cycleSpeed':
      return { ...s, speed: nextSpeed(s.speed) };
    case 'setCamera':
      return { ...s, camera: a.mode };
    case 'seek':
      return { ...s, beat: Math.min(Math.max(0, a.beat), Math.max(0, s.beatMs.length - 1)), elapsedMs: 0, status: s.status === 'playing' ? 'playing' : 'paused' };
    case 'end':
      return { ...s, status: 'ended', elapsedMs: 0 };
    case 'toggleCamera':
      return { ...s, camera: s.camera === 'cinematic' ? 'full' : 'cinematic' };
    case 'tick': {
      if (s.status !== 'playing' || a.dtMs <= 0) return s;
      let beat = s.beat;
      let elapsed = s.elapsedMs + a.dtMs * s.speed;
      while (beat < s.beatMs.length && elapsed >= s.beatMs[beat]) {
        elapsed -= s.beatMs[beat];
        if (beat + 1 >= s.beatMs.length) return { ...s, beat, elapsedMs: 0, status: 'ended' };
        beat += 1;
      }
      return { ...s, beat, elapsedMs: elapsed };
    }
  }
}
