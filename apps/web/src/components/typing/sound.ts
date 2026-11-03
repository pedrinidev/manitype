/** Sonido de pulsación sintetizado con Web Audio (sin archivos de audio). */
let context: AudioContext | null = null;

export function playKeySound(correct: boolean): void {
  try {
    context ??= new AudioContext();
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = correct ? 'triangle' : 'square';
    osc.frequency.value = correct ? 520 + Math.random() * 60 : 180;
    gain.gain.setValueAtTime(0.045, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.05);
    osc.connect(gain).connect(context.destination);
    osc.start();
    osc.stop(context.currentTime + 0.06);
  } catch {
    /* audio no disponible */
  }
}
