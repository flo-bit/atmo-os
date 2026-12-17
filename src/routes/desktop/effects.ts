// Only a same-tab return from a recent sign-in should animate, never a normal reload.
export function unlockMarker(start = false) {
	try {
		const key = 'atmo:unlock';
		const previous = Number(sessionStorage.getItem(key));
		if (start) sessionStorage.setItem(key, String(Date.now()));
		else sessionStorage.removeItem(key);
		return previous > Date.now() - 15 * 60_000;
	} catch {
		return false;
	}
}

export function animateInstall(uri: string, source: HTMLElement, mobile: boolean, layer: number) {
	if (!source?.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const start = source.getBoundingClientRect();
	if (!start.width) return;
	const desktop = source.closest<HTMLElement>('.desktop');
	const icon = desktop?.querySelector<HTMLElement>(`[data-launcher="${CSS.escape(uri)}"] > span`);
	const end = icon?.getBoundingClientRect();
	// Never change pages or close a fullscreen store to reveal a new icon.
	if (
		mobile ||
		!desktop ||
		!icon ||
		!end ||
		end.left < 0 ||
		end.right > innerWidth ||
		icon.closest('[inert]')
	) {
		source.animate([{ scale: '1' }, { scale: '1.06' }, { scale: '1' }], {
			duration: 280,
			id: 'install'
		});
		return;
	}
	const copy = icon.cloneNode(true) as HTMLElement;
	copy.setAttribute('aria-hidden', 'true');
	Object.assign(copy.style, {
		position: 'fixed',
		left: `${end.x}px`,
		top: `${end.y}px`,
		pointerEvents: 'none',
		zIndex: layer + 2
	});
	desktop.appendChild(copy);
	const dx = start.x + start.width / 2 - end.x - end.width / 2;
	const dy = start.y + start.height / 2 - end.y - end.height / 2;
	const flight = copy.animate(
		[
			{ transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0 },
			{ opacity: 1, offset: 0.2 },
			{ transform: 'translate(0,0) scale(1)', opacity: 1 }
		],
		{ duration: 430, easing: 'cubic-bezier(.2,.7,.25,1)', id: 'install' }
	);
	flight.onfinish = flight.oncancel = () => copy.remove();
}

export function createChime() {
	let audio: AudioContext | undefined;
	return {
		play(hz: number) {
			if (!navigator.userActivation?.hasBeenActive || document.hidden) return;
			try {
				audio ??= new AudioContext();
				if (audio.state === 'suspended') void audio.resume().catch(() => {});
				const tone = audio.createOscillator();
				const volume = audio.createGain();
				const now = audio.currentTime;
				tone.frequency.value = hz;
				volume.gain.setValueAtTime(0, now);
				volume.gain.linearRampToValueAtTime(0.025, now + 0.008);
				volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
				tone.connect(volume).connect(audio.destination);
				tone.start(now);
				tone.stop(now + 0.14);
			} catch {
				/* Audio is optional. */
			}
		},
		close() {
			void audio?.close().catch(() => {});
			audio = undefined;
		}
	};
}
