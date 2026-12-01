/**
 * xr-hud3d.js — Consola Espacial 3D de Seguridad, Escenas y Autorregistro Rápido para Meta Quest (VR / AR).
 *
 * Interactiva mediante puntero láser de mandos Quest Touch, toque directo con el dedo índice (Hand Tracking) y ratón.
 */

import * as THREE from 'three';
import { SCENE_CATALOG } from './scenes.js';

const W = 920, H = 1080;
const SANS = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

export class SpatialSafetyConsole {
	constructor(actions) {
		this.actions = actions;
		this.canvas = document.createElement('canvas');
		this.canvas.width = W;
		this.canvas.height = H;
		this.ctx = this.canvas.getContext('2d');
		this.tex = new THREE.CanvasTexture(this.canvas);
		this.tex.colorSpace = THREE.SRGBColorSpace;
		this.tex.anisotropy = 8;

		this.physW = 0.46;
		this.physH = (0.46 * H) / W;

		this.group = new THREE.Group();
		this.group.visible = false; // Visible automáticamente en sesiones XR o al invocar

		this.mesh = new THREE.Mesh(
			new THREE.PlaneGeometry(this.physW, this.physH),
			new THREE.MeshBasicMaterial({ map: this.tex, transparent: true })
		);
		this.mesh.name = 'xr-safety-console';
		this.group.add(this.mesh);

		const back = new THREE.Mesh(
			new THREE.BoxGeometry(this.physW + 0.016, this.physH + 0.016, 0.008),
			new THREE.MeshStandardMaterial({ color: 0x1a222c, metalness: 0.65, roughness: 0.35 })
		);
		back.position.z = -0.005;
		this.group.add(back);

		this.buttons = [];
		this.hover = null;
		this.selectedSuds = 5;
		this.lastSavedFlash = 0;
		this.dirty = true;
		this.lastDraw = 0;
	}

	layout(state) {
		const b = [];
		const row = (y, h, items) => {
			const gap = 14;
			const w = (W - 64 - gap * (items.length - 1)) / items.length;
			items.forEach((it, i) => b.push({ ...it, x: 32 + i * (w + gap), y, w, h }));
		};

		// Botón gigante superior de emergencia / aire libre
		row(156, 108, [
			{
				id: 'scene:calm',
				label: state.sceneId === 'calm' ? '🌿 EN AIRE LIBRE · RESPIRA CON CALMA' : '🌿 AIRE LIBRE / CALMA INMEDIATA (Botón B/Y)',
				calm: true,
				active: state.sceneId === 'calm'
			}
		]);

		// Selector de las 4 escenas
		row(290, 92, ['elevator', 'tunnel', 'shrinking', 'insects'].map((id) => ({
			id: `scene:${id}`,
			label: `${SCENE_CATALOG[id].icon} ${SCENE_CATALOG[id].shortTitle}`,
			active: state.sceneId === id
		})));

		// Selector gradual de Intensidad 1..5
		row(432, 82, [1, 2, 3, 4, 5].map((lvl) => ({
			id: `level:${lvl}`,
			label: `Nivel ${lvl}`,
			active: state.intensity === lvl
		})));

		// Registro rápido de ansiedad sentida (SUDS 0..10) sin quitarse las gafas
		row(604, 78, [0, 2, 4, 6, 8, 10].map((v) => ({
			id: `suds:${v}`,
			label: `${v}`,
			active: this.selectedSuds === v
		})));

		row(700, 84, [
			{
				id: 'quickSave',
				label: performance.now() - this.lastSavedFlash < 1800
					? '✓ Guardado en el Cuaderno'
					: `💾 Anotar ansiedad (${this.selectedSuds}/10) en esta escena`,
				accent: true
			}
		]);

		// Fila de utilidades (Pausa de muros / Sonido / Salir)
		row(820, 84, [
			{
				id: 'toggleSound',
				label: state.soundOn ? '🔊 Sonido: Sí' : '🔇 Silencio',
				active: state.soundOn
			},
			{
				id: 'toggleWalls',
				label: state.wallsPaused ? '▶ Reanudar muros' : '❚❚ Fijar distancia',
				active: state.wallsPaused
			},
			{
				id: 'exitXR',
				label: '✕ Salir de VR / AR',
				danger: true
			}
		]);

		this.buttons = b;
	}

	draw(state) {
		this.layout(state);
		const ctx = this.ctx;
		ctx.clearRect(0, 0, W, H);

		ctx.fillStyle = 'rgba(10, 15, 24, 0.95)';
		ctx.strokeStyle = 'rgba(130, 185, 225, 0.55)';
		ctx.lineWidth = 4;
		ctx.beginPath();
		ctx.roundRect(8, 8, W - 16, H - 16, 34);
		ctx.fill();
		ctx.stroke();

		// Cabecera y cronómetro de exposición
		const sc = SCENE_CATALOG[state.sceneId] || SCENE_CATALOG.elevator;
		ctx.textAlign = 'left';
		ctx.fillStyle = '#8ad4ff';
		ctx.font = `700 24px ${SANS}`;
		ctx.fillText('CONSOLA DE CONTROL Y SEGURIDAD · CLAUSTROFOBIA XR', 34, 54);

		ctx.fillStyle = '#f2f6fc';
		ctx.font = `700 36px ${SANS}`;
		ctx.fillText(`${sc.icon} ${sc.title}`, 34, 104);

		ctx.textAlign = 'right';
		ctx.fillStyle = '#9ef5d8';
		ctx.font = `700 32px monospace`;
		ctx.fillText(`⏱ ${state.timerText}`, W - 34, 102);

		ctx.textAlign = 'left';
		ctx.fillStyle = 'rgba(205, 218, 235, 0.78)';
		ctx.font = `600 22px ${SANS}`;
		ctx.fillText('INTENSIDAD GRADUAL DE EXPOSICIÓN (1 = Suave · 5 = Máxima)', 34, 414);
		ctx.fillText('AUTORREGISTRO RÁPIDO DE ANSIEDAD SENTIDA (0 = Ninguna · 10 = Máxima)', 34, 586);

		for (const b of this.buttons) {
			const hot = this.hover === b.id;
			ctx.beginPath();
			ctx.roundRect(b.x, b.y, b.w, b.h, 18);
			if (b.calm) {
				ctx.fillStyle = hot ? 'rgba(46, 204, 148, 0.52)' : b.active ? 'rgba(46, 204, 148, 0.38)' : 'rgba(36, 168, 120, 0.26)';
				ctx.strokeStyle = '#62f5c0';
			} else if (b.danger) {
				ctx.fillStyle = hot ? 'rgba(255, 95, 80, 0.42)' : 'rgba(255, 82, 68, 0.20)';
				ctx.strokeStyle = 'rgba(255, 145, 130, 0.7)';
			} else if (b.accent) {
				ctx.fillStyle = hot ? 'rgba(88, 175, 255, 0.38)' : 'rgba(88, 175, 255, 0.22)';
				ctx.strokeStyle = '#84c8ff';
			} else if (b.active) {
				ctx.fillStyle = 'rgba(116, 192, 255, 0.30)';
				ctx.strokeStyle = '#8cd0ff';
			} else {
				ctx.fillStyle = hot ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.06)';
				ctx.strokeStyle = 'rgba(180, 205, 230, 0.28)';
			}
			ctx.lineWidth = b.calm || b.active ? 3.5 : 2;
			ctx.fill();
			ctx.stroke();

			ctx.fillStyle = '#f6fbff';
			ctx.font = `700 ${b.calm ? 27 : 24}px ${SANS}`;
			ctx.textAlign = 'center';
			ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 9, b.w - 18);
		}

		ctx.textAlign = 'center';
		ctx.fillStyle = 'rgba(185, 202, 222, 0.68)';
		ctx.font = `500 20px ${SANS}`;
		ctx.fillText('Mandos Quest: Botón A/X trae este panel · Botón B/Y activa Aire Libre al instante', W / 2, 962, W - 64);
		ctx.fillText('Créditos y contacto: elswork@gmail.com · Uso voluntario y gradual', W / 2, 1004, W - 64);
		ctx.textAlign = 'left';

		this.tex.needsUpdate = true;
		this.dirty = false;
	}

	update(state, now) {
		if (!this.group.visible) return;
		if (this.dirty || now - this.lastDraw > 250) {
			this.lastDraw = now;
			this.draw(state);
		}
	}

	hitTest(uv) {
		if (!uv || !this.group.visible) return null;
		const x = uv.x * W;
		const y = (1 - uv.y) * H;
		return this.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
	}

	setHover(hit) {
		const id = hit?.id || null;
		if (id !== this.hover) {
			this.hover = id;
			this.dirty = true;
		}
	}

	interact(hit) {
		if (!hit) return false;
		const now = performance.now();
		if (this._lastPress && now - this._lastPress < 260) return true;
		this._lastPress = now;

		if (hit.id.startsWith('scene:')) {
			this.actions.setScene?.(hit.id.slice(6));
		} else if (hit.id.startsWith('level:')) {
			this.actions.setIntensity?.(Number(hit.id.slice(6)));
		} else if (hit.id.startsWith('suds:')) {
			this.selectedSuds = Number(hit.id.slice(5));
		} else if (hit.id === 'quickSave') {
			this.actions.quickLog?.(this.selectedSuds);
			this.lastSavedFlash = now;
		} else if (hit.id === 'toggleSound') {
			this.actions.toggleSound?.();
		} else if (hit.id === 'toggleWalls') {
			this.actions.toggleWalls?.();
		} else if (hit.id === 'exitXR') {
			this.actions.exitXR?.();
		}
		this.dirty = true;
		return true;
	}
}
