const NOTES = [523.25, 783.99] as const;
const APART_S = 0.18;
const LENGTH_S = 1.4;

/** Two soft notes. A browser may refuse them on a page nobody has pressed anything on. */
export function chime(): void {
	const audio = new AudioContext();

	for (const [index, hertz] of NOTES.entries()) {
		const at = audio.currentTime + index * APART_S;
		const tone = audio.createOscillator();
		const loudness = audio.createGain();
		tone.frequency.value = hertz;
		loudness.gain.setValueAtTime(0, at);
		loudness.gain.linearRampToValueAtTime(0.2, at + 0.02);
		loudness.gain.exponentialRampToValueAtTime(0.001, at + LENGTH_S);
		tone.connect(loudness).connect(audio.destination);
		tone.start(at);
		tone.stop(at + LENGTH_S);
	}

	setTimeout(() => void audio.close(), (NOTES.length * APART_S + LENGTH_S) * 1000);
}
