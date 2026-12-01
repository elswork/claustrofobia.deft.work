/**
 * audio-engine.js — Motor Psicoacústico y Binaural 3D (HRTF) para claustrofobia.deft.work
 *
 * 100 % Web Audio API generativo (0 archivos externos):
 *   1. Ascensor bloqueado: balasto fluorescente de 100/200 Hz en techo, chispazo de parpadeo,
 *      crujidos de cable de acero en hueco superior, sacudida de freno y latido somático.
 *   2. Túnel / Tubo estrecho: pulsos rítmicos electromagnéticos envolventes (resonancia / conducto),
 *      ventilación subterránea comprimida y goteo reverberante a distancia variable.
 *   3. Cuarto que se encoge: 4 fuentes HRTF en las paredes N/S/E/O que se acercan físicamente
 *      al oyente con fricción grave de hormigón cuando los muros avanzan.
 *   4. Hueco cerrado con bichos: 6 fuentes HRTF móviles que orbitan suelo, paredes y techo con
 *      ráfagas micro-percusivas quitinosas (patas sobre madera/piedra) y aleteo puntual.
 *   5. Aire Libre / Calma: brisa abierta suave y acordes armónicos serenos para recuperación inmediata.
 */

export class ClaustroAudioEngine {
	constructor() {
		this.ctx = null;
		this.enabled = true;
		this.heartbeatEnabled = true;
		this.sceneId = 'elevator';
		this.intensity = 2; // 1..5
		this.wallGrindLevel = 0;

		this.nextBeatAt = 0;
		this.nextEventAt = 0;
		this.nextBugAt = 0;
		this.schedulerTimer = null;

		this.sceneNodes = [];
		this.wallPanners = [];
		this.bugPanners = [];
	}

	ensure() {
		if (this.ctx) return this.ctx;
		const AC = window.AudioContext || window.webkitAudioContext;
		if (!AC) return null;
		const ctx = (this.ctx = new AC());

		this.master = ctx.createGain();
		this.master.gain.value = 0.88;

		const comp = ctx.createDynamicsCompressor();
		comp.threshold.value = -14;
		comp.ratio.value = 4.0;
		comp.attack.value = 0.005;
		comp.release.value = 0.18;
		this.master.connect(comp).connect(ctx.destination);

		// Reverberación corta y metálica de recinto estrecho (box resonance)
		this.boxReverb = ctx.createConvolver();
		this.boxReverb.buffer = this.makeImpulse(0.42, 4.2, true);
		this.boxWet = ctx.createGain();
		this.boxWet.gain.value = 0.28;
		this.boxReverb.connect(this.boxWet).connect(this.master);

		// Reverberación abierta y sedosa para el Santuario de Calma
		this.openReverb = ctx.createConvolver();
		this.openReverb.buffer = this.makeImpulse(2.8, 2.2, false);
		this.openWet = ctx.createGain();
		this.openWet.gain.value = 0.35;
		this.openReverb.connect(this.openWet).connect(this.master);

		// Ruido marrón/rosa base reutilizable (4 segundos en bucle)
		this.noiseBuffer = this.makeNoiseBuffer(4.0);

		// 4 emisores HRTF para muros móviles (N, S, O, E)
		this.setupWallGrinders();
		// 6 emisores HRTF para correteo espacial de insectos
		this.setupBugPanners();

		this.schedulerTimer = setInterval(() => this.tick(), 90);

		document.addEventListener('visibilitychange', () => {
			if (!this.ctx) return;
			if (document.hidden) this.ctx.suspend().catch(() => {});
			else if (this.enabled) this.ctx.resume().catch(() => {});
		});

		this.applySceneAudio(this.sceneId);
		return ctx;
	}

	resume() {
		const ctx = this.ensure();
		if (ctx && ctx.state === 'suspended' && this.enabled) {
			ctx.resume().catch(() => {});
		}
	}

	setEnabled(on) {
		this.enabled = !!on;
		if (!this.ctx) {
			if (this.enabled) this.resume();
			return this.enabled;
		}
		const now = this.ctx.currentTime;
		this.master.gain.cancelScheduledValues(now);
		this.master.gain.setValueAtTime(this.master.gain.value, now);
		this.master.gain.linearRampToValueAtTime(this.enabled ? 0.88 : 0.0, now + 0.18);
		if (this.enabled && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
		return this.enabled;
	}

	setIntensity(level) {
		this.intensity = Math.max(1, Math.min(5, Math.round(level)));
		this.updateContinuousParams();
	}

	setScene(sceneId) {
		if (this.sceneId === sceneId && this.sceneNodes.length > 0) return;
		this.sceneId = sceneId;
		if (this.ctx) this.applySceneAudio(sceneId);
	}

	makeImpulse(seconds, decay, metallic = false) {
		const ctx = this.ctx;
		const len = Math.floor(ctx.sampleRate * seconds);
		const buf = ctx.createBuffer(2, len, ctx.sampleRate);
		for (let ch = 0; ch < 2; ch++) {
			const d = buf.getChannelData(ch);
			for (let i = 0; i < len; i++) {
				const t = i / ctx.sampleRate;
				let sample = Math.random() * 2 - 1;
				if (metallic) {
					sample += 0.35 * Math.sin(t * 920) * Math.sin(t * 310);
				}
				d[i] = sample * Math.pow(1 - i / len, decay);
			}
		}
		return buf;
	}

	makeNoiseBuffer(seconds) {
		const ctx = this.ctx;
		const len = Math.floor(ctx.sampleRate * seconds);
		const buf = ctx.createBuffer(1, len, ctx.sampleRate);
		const d = buf.getChannelData(0);
		let last = 0;
		for (let i = 0; i < len; i++) {
			const white = Math.random() * 2 - 1;
			last = (last + 0.04 * white) / 1.04;
			d[i] = last * 2.6 + white * 0.18;
		}
		return buf;
	}

	makePanner(x, y, z, refDist = 0.65) {
		const ctx = this.ctx;
		if (!ctx.createPanner) {
			const g = ctx.createGain();
			g._setPos = () => {};
			return g;
		}
		const p = ctx.createPanner();
		p.panningModel = 'HRTF';
		p.distanceModel = 'inverse';
		p.refDistance = refDist;
		p.maxDistance = 12;
		p.rolloffFactor = 1.25;
		p._setPos = (nx, ny, nz) => {
			const t = ctx.currentTime;
			if (p.positionX) {
				p.positionX.setTargetAtTime(nx, t, 0.04);
				p.positionY.setTargetAtTime(ny, t, 0.04);
				p.positionZ.setTargetAtTime(nz, t, 0.04);
			} else {
				p.setPosition(nx, ny, nz);
			}
		};
		p._setPos(x, y, z);
		return p;
	}

	setupWallGrinders() {
		const ctx = this.ctx;
		const dirs = [
			[0, 1.35, -1.5],
			[0, 1.35, 1.5],
			[-1.5, 1.35, 0],
			[1.5, 1.35, 0]
		];
		this.wallPanners = dirs.map(([x, y, z], idx) => {
			const src = ctx.createBufferSource();
			src.buffer = this.noiseBuffer;
			src.loop = true;
			src.playbackRate.value = 0.52 + idx * 0.06;

			const lp = ctx.createBiquadFilter();
			lp.type = 'bandpass';
			lp.frequency.value = 95 + idx * 18;
			lp.Q.value = 1.4;

			const gain = ctx.createGain();
			gain.gain.value = 0.0;

			const panner = this.makePanner(x, y, z, 0.5);
			src.connect(lp).connect(gain).connect(panner);
			panner.connect(this.master);
			panner.connect(this.boxReverb);
			src.start(0, idx * 0.7);
			return { panner, gain, lp };
		});
	}

	setupBugPanners() {
		for (let i = 0; i < 6; i++) {
			const p = this.makePanner(Math.cos(i) * 0.7, 0.4 + (i % 3) * 0.65, Math.sin(i) * 0.7, 0.35);
			p.connect(this.master);
			p.connect(this.boxReverb);
			this.bugPanners.push(p);
		}
	}

	clearSceneNodes() {
		if (!this.ctx) return;
		const now = this.ctx.currentTime;
		for (const n of this.sceneNodes) {
			try {
				if (n.gain) {
					n.gain.gain.cancelScheduledValues(now);
					n.gain.gain.setValueAtTime(n.gain.gain.value, now);
					n.gain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
				}
				if (n.stop) n.stop(now + 0.18);
			} catch { /* ignore */ }
		}
		this.sceneNodes = [];
		this.setWallGrind(0, 1.6);
	}

	applySceneAudio(sceneId) {
		this.clearSceneNodes();
		const ctx = this.ctx;
		if (!ctx) return;
		const now = ctx.currentTime;

		if (sceneId === 'elevator') {
			// Zumbido eléctrico de tubo fluorescente en techo (0, 2.2, 0)
			const ceilPan = this.makePanner(0, 2.2, 0, 0.8);
			ceilPan.connect(this.master);
			ceilPan.connect(this.boxReverb);

			const humGain = ctx.createGain();
			humGain.gain.setValueAtTime(0.001, now);
			humGain.gain.linearRampToValueAtTime(0.032, now + 0.4);
			humGain.connect(ceilPan);

			for (const [freq, amp] of [[100, 0.55], [200, 0.3], [300, 0.15]]) {
				const o = ctx.createOscillator();
				const g = ctx.createGain();
				o.type = 'sawtooth';
				o.frequency.value = freq;
				g.gain.value = amp;
				const lp = ctx.createBiquadFilter();
				lp.type = 'lowpass';
				lp.frequency.value = 540;
				o.connect(lp).connect(g).connect(humGain);
				o.start(now);
				this.sceneNodes.push({ stop: (t) => o.stop(t), gain: humGain, kind: 'hum' });
			}
			this.playElevatorJolt(0.75);
		} else if (sceneId === 'tunnel') {
			// Ventilación opresiva de conducto cerrado
			const src = ctx.createBufferSource();
			src.buffer = this.noiseBuffer;
			src.loop = true;
			const bp = ctx.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 145;
			bp.Q.value = 2.2;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.001, now);
			g.gain.linearRampToValueAtTime(0.085, now + 0.5);
			src.connect(bp).connect(g);
			g.connect(this.master);
			g.connect(this.boxReverb);
			src.start(now);
			this.sceneNodes.push({ stop: (t) => src.stop(t), gain: g, filter: bp, kind: 'duct' });
		} else if (sceneId === 'shrinking') {
			// Tono sub-grave de presión de recinto sellado
			const o = ctx.createOscillator();
			const g = ctx.createGain();
			o.type = 'sine';
			o.frequency.value = 54;
			g.gain.setValueAtTime(0.001, now);
			g.gain.linearRampToValueAtTime(0.045, now + 0.6);
			o.connect(g).connect(this.master);
			o.start(now);
			this.sceneNodes.push({ stop: (t) => o.stop(t), gain: g, osc: o, kind: 'pressure' });
		} else if (sceneId === 'insects') {
			// Atmósfera húmeda cavernosa baja
			const src = ctx.createBufferSource();
			src.buffer = this.noiseBuffer;
			src.loop = true;
			src.playbackRate.value = 0.7;
			const lp = ctx.createBiquadFilter();
			lp.type = 'lowpass';
			lp.frequency.value = 210;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.001, now);
			g.gain.linearRampToValueAtTime(0.05, now + 0.5);
			src.connect(lp).connect(g).connect(this.master);
			src.start(now);
			this.sceneNodes.push({ stop: (t) => src.stop(t), gain: g, kind: 'cellar' });
		} else if (sceneId === 'calm') {
			// Brisa serena abierta + acorde cálido de calma
			const src = ctx.createBufferSource();
			src.buffer = this.noiseBuffer;
			src.loop = true;
			const bp = ctx.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 420;
			bp.Q.value = 0.45;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.001, now);
			g.gain.linearRampToValueAtTime(0.04, now + 1.2);
			src.connect(bp).connect(g).connect(this.openReverb);
			src.start(now);
			this.sceneNodes.push({ stop: (t) => src.stop(t), gain: g, kind: 'breeze' });

			for (const freq of [174.61, 261.63, 392.0]) {
				const o = ctx.createOscillator();
				const og = ctx.createGain();
				o.type = 'sine';
				o.frequency.value = freq;
				og.gain.setValueAtTime(0.0001, now);
				og.gain.linearRampToValueAtTime(0.022, now + 1.8);
				o.connect(og).connect(this.openReverb);
				o.start(now);
				this.sceneNodes.push({ stop: (t) => o.stop(t), gain: og, kind: 'pad' });
			}
		}
		this.updateContinuousParams();
	}

	updateContinuousParams() {
		if (!this.ctx) return;
		const now = this.ctx.currentTime;
		const k = (this.intensity - 1) / 4; // 0..1
		for (const n of this.sceneNodes) {
			if (n.kind === 'hum') {
				n.gain.gain.setTargetAtTime(0.022 + 0.032 * k, now, 0.2);
			} else if (n.kind === 'duct') {
				n.gain.gain.setTargetAtTime(0.06 + 0.075 * k, now, 0.2);
				if (n.filter) n.filter.frequency.setTargetAtTime(130 + 90 * k, now, 0.2);
			} else if (n.kind === 'pressure') {
				n.gain.gain.setTargetAtTime(0.035 + 0.045 * k, now, 0.2);
			}
		}
	}

	/** Actualiza volumen y proximidad 3D de los 4 muros de hormigón en la Escena 3. */
	setWallGrind(velocity01, halfSpanMeters) {
		if (!this.ctx || !this.wallPanners.length) return;
		const t = this.ctx.currentTime;
		const amp = this.sceneId === 'shrinking' ? Math.min(0.16, velocity01 * (0.07 + 0.02 * this.intensity)) : 0;
		const d = Math.max(0.35, halfSpanMeters);
		const coords = [
			[0, 1.35, -d],
			[0, 1.35, d],
			[-d, 1.35, 0],
			[d, 1.35, 0]
		];
		this.wallPanners.forEach((wp, i) => {
			wp.panner._setPos(coords[i][0], coords[i][1], coords[i][2]);
			wp.gain.gain.setTargetAtTime(amp, t, 0.08);
		});
	}

	/** Sacudida mecánica grave y freno metálico del ascensor bloqueado. */
	playElevatorJolt(strength = 0.8) {
		if (!this.ctx || !this.enabled) return;
		const ctx = this.ctx, t = ctx.currentTime;
		const o = ctx.createOscillator(), g = ctx.createGain();
		o.type = 'triangle';
		o.frequency.setValueAtTime(92, t);
		o.frequency.exponentialRampToValueAtTime(28, t + 0.28);
		g.gain.setValueAtTime(0.22 * strength, t);
		g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
		o.connect(g);
		g.connect(this.master);
		g.connect(this.boxReverb);
		o.start(t);
		o.stop(t + 0.36);

		// Chirrido metálico corto en techo
		const c = ctx.createOscillator(), cg = ctx.createGain();
		c.type = 'sawtooth';
		c.frequency.setValueAtTime(640, t + 0.04);
		c.frequency.linearRampToValueAtTime(410, t + 0.22);
		const bp = ctx.createBiquadFilter();
		bp.type = 'bandpass';
		bp.frequency.value = 1100;
		bp.Q.value = 6.0;
		cg.gain.setValueAtTime(0.045 * strength, t + 0.04);
		cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
		const pan = this.makePanner(0.15, 2.35, -0.1, 0.7);
		c.connect(bp).connect(cg).connect(pan);
		pan.connect(this.boxReverb);
		c.start(t + 0.04);
		c.stop(t + 0.26);
	}

	/** Chispazo corto cuando parpadea el tubo fluorescente o la bombilla. */
	playLightFlicker(x = 0, y = 2.1, z = 0) {
		if (!this.ctx || !this.enabled) return;
		const ctx = this.ctx, t = ctx.currentTime;
		const src = ctx.createBufferSource();
		src.buffer = this.noiseBuffer;
		const hp = ctx.createBiquadFilter();
		hp.type = 'bandpass';
		hp.frequency.value = 3400;
		hp.Q.value = 3.2;
		const g = ctx.createGain();
		g.gain.setValueAtTime(0.045, t);
		g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
		const pan = this.makePanner(x, y, z, 0.6);
		src.connect(hp).connect(g).connect(pan);
		pan.connect(this.master);
		src.start(t, Math.random() * 2.0, 0.06);
	}

	/** Pitido seco de botón de ascensor bloqueado sin respuesta. */
	playDeadButtonBeep() {
		if (!this.ctx || !this.enabled) return;
		const ctx = this.ctx, t = ctx.currentTime;
		for (let i = 0; i < 2; i++) {
			const o = ctx.createOscillator(), g = ctx.createGain();
			o.type = 'square';
			o.frequency.value = 310;
			const st = t + i * 0.11;
			g.gain.setValueAtTime(0.04, st);
			g.gain.exponentialRampToValueAtTime(0.0001, st + 0.075);
			o.connect(g).connect(this.boxReverb);
			o.start(st);
			o.stop(st + 0.08);
		}
	}

	/** Pulso electromagnético tipo tubo RMN / resonancia metálica en túnel. */
	playTunnelPulse() {
		if (!this.ctx || !this.enabled) return;
		const ctx = this.ctx, t = ctx.currentTime;
		const bursts = 3 + this.intensity;
		const angle = Math.random() * Math.PI * 2;
		const pan = this.makePanner(Math.cos(angle) * 0.45, 1.35 + (Math.random() - 0.5) * 0.3, Math.sin(angle) * 0.8 - 0.3, 0.5);
		pan.connect(this.master);
		pan.connect(this.boxReverb);

		for (let i = 0; i < bursts; i++) {
			const st = t + i * (0.095 - this.intensity * 0.008);
			const o = ctx.createOscillator(), g = ctx.createGain();
			o.type = 'sawtooth';
			o.frequency.setValueAtTime(290 + (this.intensity * 32), st);
			o.frequency.exponentialRampToValueAtTime(140, st + 0.045);
			const bp = ctx.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 680;
			bp.Q.value = 3.5;
			g.gain.setValueAtTime(0.055 + this.intensity * 0.01, st);
			g.gain.exponentialRampToValueAtTime(0.0001, st + 0.05);
			o.connect(bp).connect(g).connect(pan);
			o.start(st);
			o.stop(st + 0.055);
		}
	}

	/** Goteo subterráneo reverberante en el túnel o sótano. */
	playWaterDrip() {
		if (!this.ctx || !this.enabled) return;
		const ctx = this.ctx, t = ctx.currentTime;
		const o = ctx.createOscillator(), g = ctx.createGain();
		o.type = 'sine';
		const f0 = 950 + Math.random() * 550;
		o.frequency.setValueAtTime(f0, t);
		o.frequency.exponentialRampToValueAtTime(f0 * 1.65, t + 0.045);
		g.gain.setValueAtTime(0.05, t);
		g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
		const pan = this.makePanner((Math.random() - 0.5) * 1.2, 0.2, -1.2 - Math.random() * 2.2, 0.6);
		o.connect(g).connect(pan);
		pan.connect(this.boxReverb);
		o.start(t);
		o.stop(t + 0.075);
	}

	/** Ráfaga quitinosa 3D HRTF de patas de insectos correteando cerca del usuario. */
	playBugScurry() {
		if (!this.ctx || !this.enabled || !this.bugPanners.length) return;
		const ctx = this.ctx, t = ctx.currentTime;
		const pan = this.bugPanners[Math.floor(Math.random() * this.bugPanners.length)];
		const radius = Math.max(0.32, 1.05 - this.intensity * 0.13);
		const ang = Math.random() * Math.PI * 2;
		const y = Math.random() < 0.35 ? 0.08 : 0.6 + Math.random() * 1.45;
		pan._setPos(Math.cos(ang) * radius, y, Math.sin(ang) * radius);

		const steps = 4 + Math.floor(Math.random() * (4 + this.intensity * 2));
		for (let i = 0; i < steps; i++) {
			const st = t + i * (0.022 + Math.random() * 0.018);
			const src = ctx.createBufferSource();
			src.buffer = this.noiseBuffer;
			const bp = ctx.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 2800 + Math.random() * 3200;
			bp.Q.value = 4.5;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.032 + this.intensity * 0.009, st);
			g.gain.exponentialRampToValueAtTime(0.0001, st + 0.014);
			src.connect(bp).connect(g).connect(pan);
			src.start(st, Math.random() * 2.5, 0.018);
		}

		// En intensidades 4-5, ocasional zumbido rápido de élitros
		if (this.intensity >= 4 && Math.random() < 0.22) {
			const o = ctx.createOscillator(), og = ctx.createGain();
			o.type = 'sawtooth';
			o.frequency.setValueAtTime(155 + Math.random() * 35, t);
			const lp = ctx.createBiquadFilter();
			lp.type = 'lowpass';
			lp.frequency.value = 680;
			og.gain.setValueAtTime(0.0001, t);
			og.gain.linearRampToValueAtTime(0.035, t + 0.06);
			og.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
			o.connect(lp).connect(og).connect(pan);
			o.start(t);
			o.stop(t + 0.30);
		}
	}

	/** Latido cardíaco sub-grave (lub-dub) proporcional al nivel de intensidad. */
	playHeartbeat(t) {
		const ctx = this.ctx;
		const amp = 0.04 + (this.intensity - 1) * 0.032;
		for (const [dt, fStart, fEnd, k] of [[0, 64, 34, 1.0], [0.21, 58, 31, 0.72]]) {
			const o = ctx.createOscillator(), g = ctx.createGain();
			o.type = 'sine';
			o.frequency.setValueAtTime(fStart, t + dt);
			o.frequency.exponentialRampToValueAtTime(fEnd, t + dt + 0.14);
			g.gain.setValueAtTime(0.0001, t + dt);
			g.gain.linearRampToValueAtTime(amp * k, t + dt + 0.018);
			g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.17);
			o.connect(g).connect(this.master);
			o.start(t + dt);
			o.stop(t + dt + 0.19);
		}
	}

	tick() {
		if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
		const now = this.ctx.currentTime;

		if (this.sceneId !== 'calm' && this.heartbeatEnabled && this.intensity >= 2) {
			if (now >= this.nextBeatAt) {
				this.playHeartbeat(now + 0.02);
				const bpm = 52 + this.intensity * 9.5; // 71 .. 99.5 BPM
				this.nextBeatAt = now + 60 / bpm;
			}
		}

		if (this.sceneId === 'elevator' && now >= this.nextEventAt) {
			if (Math.random() < 0.45) this.playElevatorJolt(0.3 + this.intensity * 0.12);
			this.nextEventAt = now + Math.max(2.6, 8.5 - this.intensity * 1.1) + Math.random() * 2.5;
		} else if (this.sceneId === 'tunnel' && now >= this.nextEventAt) {
			if (Math.random() < 0.72) this.playTunnelPulse();
			else this.playWaterDrip();
			this.nextEventAt = now + Math.max(0.85, 3.2 - this.intensity * 0.42) + Math.random() * 0.8;
		} else if (this.sceneId === 'shrinking' && now >= this.nextEventAt) {
			this.playElevatorJolt(0.25 + this.intensity * 0.1);
			this.nextEventAt = now + 3.5 + Math.random() * 2.5;
		} else if (this.sceneId === 'insects') {
			if (now >= this.nextBugAt) {
				this.playBugScurry();
				this.nextBugAt = now + Math.max(0.16, 1.35 - this.intensity * 0.23) + Math.random() * 0.35;
			}
			if (now >= this.nextEventAt) {
				this.playWaterDrip();
				this.nextEventAt = now + 4.0 + Math.random() * 3.5;
			}
		}
	}

	updateListener(camera) {
		if (!this.ctx || this.ctx.state !== 'running' || !camera || !this.ctx.listener) return;
		const L = this.ctx.listener;
		const e = camera.matrixWorld.elements;
		const px = e[12], py = e[13], pz = e[14];
		const fx = -e[8], fy = -e[9], fz = -e[10];
		const ux = e[4], uy = e[5], uz = e[6];
		const t = this.ctx.currentTime;
		if (L.positionX) {
			L.positionX.setTargetAtTime(px, t, 0.03);
			L.positionY.setTargetAtTime(py, t, 0.03);
			L.positionZ.setTargetAtTime(pz, t, 0.03);
			L.forwardX.setTargetAtTime(fx, t, 0.03);
			L.forwardY.setTargetAtTime(fy, t, 0.03);
			L.forwardZ.setTargetAtTime(fz, t, 0.03);
			L.upX.setTargetAtTime(ux, t, 0.03);
			L.upY.setTargetAtTime(uy, t, 0.03);
			L.upZ.setTargetAtTime(uz, t, 0.03);
		} else if (L.setPosition) {
			L.setPosition(px, py, pz);
			L.setOrientation(fx, fy, fz, ux, uy, uz);
		}
	}
}
