// SOS audio in short clips. One promise: once stop() was called, the microphone is never started again by this loop.
// (Before, entering the PIN while a clip was being saved let the loop start the next clip after the SOS had ended. The
// microphone stayed on, and the phone gave silence to the fake call and to Sakhi. Found on a device, 2026-12-19.)
export interface Mic { prepare(): Promise<void>; record(): void; stop(): Promise<void>; isRecording(): boolean }
export interface ClipLoop { stop(): Promise<void>; running(): boolean }

/** Starts recording; every `everyMs` the clip is closed, `save` is called, and the next one begins. Throws if the microphone cannot start. */
export async function startClips(mic: Mic, o: { everyMs: number; save(): Promise<void>; onClip(n: number): void; onProblem(e: unknown): void }): Promise<ClipLoop> {
  let over = false;
  let n = 0;
  let busy: Promise<void> | null = null;
  const begin = async () => {
    await mic.prepare();
    if (over) return; // ended while the microphone was getting ready
    mic.record();
  };
  const close = async () => {
    const had = mic.isRecording();
    await mic.stop();
    if (!had) return;
    await o.save();
    o.onClip(++n);
  };
  await begin();
  const timer = setInterval(() => {
    if (busy || over) return;
    // a phone call can take the microphone for a while: that clip is lost, the next turn tries again
    busy = (async () => { try { await close(); } catch (e) { o.onProblem(e); } if (!over) await begin(); })().catch(o.onProblem).finally(() => { busy = null; });
  }, o.everyMs);
  return {
    running: () => !over,
    async stop() {
      if (over) return;
      over = true;
      clearInterval(timer);
      await busy;
      try { await close(); } catch (e) { o.onProblem(e); }
    },
  };
}
