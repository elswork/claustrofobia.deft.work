/**
 * main.js — Orquestador WebXR (Meta Quest VR + AR Passthrough + Seguimiento de Manos + Escritorio 3D)
 * para claustrofobia.deft.work.
 *
 * Créditos: elswork@gmail.com
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ClaustroAudioEngine } from './audio-engine.js';
import { ClaustroSceneManager, SCENE_CATALOG } from './scenes.js';
import { SpatialSafetyConsole } from './xr-hud3d.js';
import { ClinicalJournal, SYMPTOM_OPTIONS, RELIEF_OPTIONS } from './journal.js';

const $ = (id) => document.getElementById(id);

const appState = {
	sceneId: 'elevator',
	lastExposureSceneId: 'elevator',
	intensity: 2,
	mode: '3D', // '3D' | 'VR' | 'AR'
	sceneStartTime: performance.now(),
	lastExposureDurationSec: 0
};

/* ------------------------------------------------------------------ */
/*  Inicialización WebGL2 + WebXR                                      */
/* ------------------------------------------------------------------ */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070c);
scene.fog = new THREE.FogExp2(0x05070c, 0.12);

// Iluminación ambiental tenue de base para nunca quedar en negro absoluto involuntario
const ambient = new THREE.AmbientLight(0x8899b0, 0.24);
scene.add(ambient);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.03, 50);
camera.position.set(0, 1.58, 0.18);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 0.05;
controls.maxDistance = 0.55;
controls.target.set(0, 1.52, -0.25);

const audio = new ClaustroAudioEngine();
const scenes = new ClaustroSceneManager(scene, audio);

const unlockAudio = () => {
	audio.resume();
	window.removeEventListener('pointerdown', unlockAudio);
	window.removeEventListener('keydown', unlockAudio);
};
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

/* ------------------------------------------------------------------ */
/*  Cuaderno de Autorregistro Clínico (100 % local y seguro)           */
/* ------------------------------------------------------------------ */
const journal = new ClinicalJournal((count) => {
	const badge = $('journalCount');
	if (badge) badge.textContent = String(count);
});
$('journalCount').textContent = String(journal.entries.length);

function buildCheckPills(containerId, items, namePrefix) {
	const box = $(containerId);
	if (!box) return;
	items.forEach((label, idx) => {
		const lbl = document.createElement('label');
		lbl.className = 'check-pill';
		const inp = document.createElement('input');
		inp.type = 'checkbox';
		inp.value = label;
		inp.id = `${namePrefix}_${idx}`;
		const span = document.createElement('span');
		span.textContent = label;
		lbl.append(inp, span);
		box.appendChild(lbl);
	});
}
buildCheckPills('symptomChecks', SYMPTOM_OPTIONS, 'sym');
buildCheckPills('reliefChecks', RELIEF_OPTIONS, 'rel');

/* ------------------------------------------------------------------ */
/*  Acciones Unificadas (HUD 2D + Consola 3D Quest + Teclado)          */
/* ------------------------------------------------------------------ */
function formatTimer(sec) {
	const s = Math.max(0, Math.floor(sec));
	const m = Math.floor(s / 60);
	return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function currentElapsedSec() {
	return (performance.now() - appState.sceneStartTime) / 1000;
}

const actions = {
	setScene(id) {
		if (!SCENE_CATALOG[id]) return;
		if (appState.sceneId !== 'calm') {
			appState.lastExposureSceneId = appState.sceneId;
			appState.lastExposureDurationSec = currentElapsedSec();
		}
		appState.sceneId = id;
		appState.sceneStartTime = performance.now();
		scenes.setScene(id);

		// Ajustar niebla y altura de cámara en modo escritorio
		if (!xrSession) {
			const eyeY = SCENE_CATALOG[id].defaultEyeY;
			camera.position.set(0, eyeY, 0.16);
			controls.target.set(0, eyeY - 0.04, -0.28);
			scene.background = new THREE.Color(id === 'calm' ? 0x091d28 : 0x05070c);
		}
		scene.fog.density = id === 'calm' ? 0.015 : id === 'tunnel' ? 0.16 : 0.11;
		syncUI();
	},

	setIntensity(lvl) {
		appState.intensity = Math.max(1, Math.min(5, Math.round(lvl)));
		scenes.setIntensity(appState.intensity);
		syncUI();
	},

	goCalm() {
		if (appState.sceneId === 'calm') {
			actions.setScene(appState.lastExposureSceneId || 'elevator');
		} else {
			actions.setScene('calm');
		}
	},

	toggleSound() {
		audio.setEnabled(!audio.enabled);
		syncUI();
	},

	toggleHeartbeat() {
		audio.heartbeatEnabled = !audio.heartbeatEnabled;
		syncUI();
	},

	toggleWalls() {
		scenes.shrinkingPaused = !scenes.shrinkingPaused;
		syncUI();
	},

	quickLog(sudsScore) {
		const targetId = appState.sceneId === 'calm' ? appState.lastExposureSceneId : appState.sceneId;
		const sc = SCENE_CATALOG[targetId] || SCENE_CATALOG.elevator;
		const dur = appState.sceneId === 'calm' ? appState.lastExposureDurationSec : currentElapsedSec();
		journal.addEntry({
			personName: $('fPerson')?.value || 'Ángeles',
			sceneTitle: `${sc.num} · ${sc.title}`,
			mode: appState.mode,
			intensityLevel: appState.intensity,
			exposureSeconds: dur,
			anxietySuds: sudsScore,
			aftermathDuration: 'Registrado en visor XR',
			symptoms: [],
			thoughts: '',
			reliefActions: appState.sceneId === 'calm' ? ['Pasar al modo Aire Libre / Calma'] : [],
			notes: 'Anotación rápida desde la Consola 3D inmersiva.'
		});
		journal.renderList($('journalList'));
	},

	exitXR() {
		if (xrSession) xrSession.end();
	}
};

const safetyConsole = new SpatialSafetyConsole(actions);
scene.add(safetyConsole.group);

function syncUI() {
	const sc = SCENE_CATALOG[appState.sceneId];
	$('sceneSubtitle').textContent = `${sc.num} · ${sc.title} — ${sc.subtitle}`;
	$('modeBadge').textContent = appState.mode === 'VR' ? 'Visor VR' : appState.mode === 'AR' ? 'Portal AR' : 'Vista 3D';

	const calmBtn = $('btnCalm');
	const inCalm = appState.sceneId === 'calm';
	calmBtn.setAttribute('aria-pressed', String(inCalm));
	calmBtn.textContent = inCalm ? '↩ Volver a la escena' : '🌿 Aire Libre / Calma';

	document.querySelectorAll('[data-scene]').forEach((b) => {
		b.setAttribute('aria-pressed', String(b.dataset.scene === appState.sceneId));
	});
	document.querySelectorAll('[data-level]').forEach((b) => {
		b.setAttribute('aria-pressed', String(Number(b.dataset.level) === appState.intensity));
	});

	const wallBtn = $('btnPauseWalls');
	wallBtn.hidden = appState.sceneId !== 'shrinking';
	wallBtn.setAttribute('aria-pressed', String(scenes.shrinkingPaused));
	wallBtn.textContent = scenes.shrinkingPaused ? '▶ Reanudar muros' : '❚❚ Fijar muros';

	const sndBtn = $('btnSound');
	sndBtn.setAttribute('aria-pressed', String(audio.enabled));
	sndBtn.textContent = audio.enabled ? '🔊 Sonido 3D: Sí' : '🔇 Silencio';

	const hbBtn = $('btnHeartbeat');
	hbBtn.setAttribute('aria-pressed', String(audio.heartbeatEnabled));
	hbBtn.textContent = audio.heartbeatEnabled ? '💓 Latido: Sí' : '💓 Latido: No';

	safetyConsole.dirty = true;
}

/* ------------------------------------------------------------------ */
/*  Interacción Ratón / Táctil y Teclado                               */
/* ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

renderer.domElement.addEventListener('pointermove', (e) => {
	if (xrSession) return;
	const r = renderer.domElement.getBoundingClientRect();
	mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
	raycaster.setFromCamera(mouse, camera);
	// Orientar linterna en la Escena 4 siguiendo el puntero del usuario
	if (appState.sceneId === 'insects') {
		scenes.setFlashlightPose(camera.position, raycaster.ray.direction);
	}
});

renderer.domElement.addEventListener('pointerdown', (e) => {
	if (xrSession) return;
	audio.resume();
	const r = renderer.domElement.getBoundingClientRect();
	mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
	raycaster.setFromCamera(mouse, camera);

	if (appState.sceneId === 'elevator' && scenes.elevPanelMesh) {
		const hit = raycaster.intersectObject(scenes.elevPanelMesh, false)[0];
		if (hit) scenes.triggerElevatorDoorTry();
	}
});

window.addEventListener('keydown', (e) => {
	if (!$('journalModal').hidden) {
		if (e.key === 'Escape') closeJournalModal();
		return;
	}
	if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
	if (e.key === ' ' || e.key === 'Escape') {
		e.preventDefault();
		actions.goCalm();
	} else if (e.key >= '1' && e.key <= '5') {
		actions.setIntensity(Number(e.key));
	}
});

/* ------------------------------------------------------------------ */
/*  WebXR: Meta Quest VR, AR Passthrough, Mandos Touch y Manos         */
/* ------------------------------------------------------------------ */
let xrSession = null;
let needsConsolePlace = false;
let placeFrames = 0;
const xrInputs = [];
const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpDir = new THREE.Vector3();

function setupXRControllers() {
	const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
	for (let i = 0; i < 2; i++) {
		const ctrl = renderer.xr.getController(i);
		const line = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x8ad4ff, transparent: true, opacity: 0.78 }));
		line.scale.z = 2.0;
		ctrl.add(line);
		scene.add(ctrl);

		const hand = renderer.xr.getHand(i);
		scene.add(hand);

		const st = { ctrl, hand, line, source: null, isHand: false, handedness: '', prevBtns: [], poking: false };
		xrInputs.push(st);

		ctrl.addEventListener('connected', (ev) => {
			st.source = ev.data;
			st.isHand = !!ev.data.hand;
			st.handedness = ev.data.handedness || '';
		});
		ctrl.addEventListener('disconnected', () => { st.source = null; });
		ctrl.addEventListener('selectstart', () => onXRSelect(st));
	}
}
setupXRControllers();

function rayFromXR(st) {
	tmpM.identity().extractRotation(st.ctrl.matrixWorld);
	raycaster.ray.origin.setFromMatrixPosition(st.ctrl.matrixWorld);
	raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
	return raycaster;
}

function onXRSelect(st) {
	const rc = rayFromXR(st);
	if (safetyConsole.group.visible) {
		const hit = rc.intersectObject(safetyConsole.mesh, false)[0];
		if (hit && safetyConsole.interact(safetyConsole.hitTest(hit.uv))) return;
	}
	if (appState.sceneId === 'elevator' && scenes.elevPanelMesh) {
		const hitElev = rc.intersectObject(scenes.elevPanelMesh, false)[0];
		if (hitElev) scenes.triggerElevatorDoorTry();
	}
}

function summonSafetyConsole() {
	const head = camera.getWorldPosition(new THREE.Vector3());
	const fwd = camera.getWorldDirection(new THREE.Vector3());
	fwd.y = 0;
	if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
	fwd.normalize();
	const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
	safetyConsole.group.position.copy(head).addScaledVector(fwd, 0.52).addScaledVector(left, 0.18);
	safetyConsole.group.position.y = Math.max(0.65, head.y - 0.24);
	safetyConsole.group.lookAt(head.x, head.y - 0.06, head.z);
	safetyConsole.group.visible = true;
	safetyConsole.dirty = true;
}

function updateXRInputs() {
	let hovered = null;
	for (const st of xrInputs) {
		if (!st.source) {
			st.line.visible = false;
			continue;
		}
		// Seguimiento de dedo índice directo sobre la Consola 3D
		if (st.isHand && st.hand.joints['index-finger-tip'] && safetyConsole.group.visible) {
			const tipW = st.hand.joints['index-finger-tip'].getWorldPosition(tmpV);
			const local = safetyConsole.mesh.worldToLocal(tipW.clone());
			const hw = safetyConsole.physW / 2, hh = safetyConsole.physH / 2;
			const inside = Math.abs(local.x) < hw && Math.abs(local.y) < hh;
			if (inside && local.z < 0.016 && local.z > -0.03) {
				if (!st.poking) {
					const h = safetyConsole.hitTest({ x: local.x / (2 * hw) + 0.5, y: local.y / (2 * hh) + 0.5 });
					safetyConsole.interact(h);
					st.poking = true;
				}
			} else if (!inside || local.z > 0.03) {
				st.poking = false;
			}
		}

		const rc = rayFromXR(st);
		// Si estamos en la Escena 4 (Bichos), el mando derecho (o el único activo) actúa como linterna real
		if (appState.sceneId === 'insects' && (st.handedness === 'right' || !xrInputs.some((x) => x.handedness === 'right'))) {
			scenes.setFlashlightPose(rc.ray.origin, rc.ray.direction);
		}

		let hitPanel = null;
		if (safetyConsole.group.visible) {
			hitPanel = rc.intersectObject(safetyConsole.mesh, false)[0];
			if (hitPanel) hovered = safetyConsole.hitTest(hitPanel.uv);
		}
		st.line.visible = !st.isHand || !!hitPanel;
		st.line.scale.z = hitPanel ? hitPanel.distance : 1.8;

		// Botones físicos Quest Touch: A/X (índice 4) muestra/reubica consola; B/Y (índice 5) activa AIRE LIBRE inmediato
		const gp = st.source.gamepad;
		if (gp) {
			const pressed = gp.buttons.map((b) => b.pressed);
			const edge = (idx) => pressed[idx] && !st.prevBtns[idx];
			if (edge(4)) summonSafetyConsole();
			if (edge(5)) actions.goCalm();
			st.prevBtns = pressed;
		}
	}
	safetyConsole.setHover(hovered);
}

async function startXR(mode) {
	if (xrSession) {
		xrSession.end();
		return;
	}
	audio.resume();
	const sessionType = mode === 'ar' ? 'immersive-ar' : 'immersive-vr';
	const init = { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'] };
	try {
		const session = await navigator.xr.requestSession(sessionType, init);
		xrSession = session;
		appState.mode = mode === 'ar' ? 'AR' : 'VR';
		session.addEventListener('end', onXREnd);
		await renderer.xr.setSession(session);
		document.body.classList.add('xr-active');

		const isAR = mode === 'ar';
		scenes.setARMode(isAR);
		scene.background = isAR ? null : new THREE.Color(appState.sceneId === 'calm' ? 0x091d28 : 0x05070c);
		scene.fog = isAR ? null : new THREE.FogExp2(0x05070c, 0.11);
		needsConsolePlace = true;
		placeFrames = 0;
		syncUI();
	} catch (err) {
		$('xrStatus').textContent = `No se pudo iniciar ${mode.toUpperCase()}: ${err.message}`;
	}
}

function onXREnd() {
	xrSession = null;
	appState.mode = '3D';
	document.body.classList.remove('xr-active');
	scenes.setARMode(false);
	scenes.root.position.set(0, 0, 0);
	scene.background = new THREE.Color(appState.sceneId === 'calm' ? 0x091d28 : 0x05070c);
	scene.fog = new THREE.FogExp2(0x05070c, 0.11);
	safetyConsole.group.visible = false;
	const eyeY = SCENE_CATALOG[appState.sceneId].defaultEyeY;
	camera.position.set(0, eyeY, 0.16);
	controls.target.set(0, eyeY - 0.04, -0.28);
	syncUI();
}

/* ------------------------------------------------------------------ */
/*  Eventos del DOM y Modal del Cuaderno Clínico                       */
/* ------------------------------------------------------------------ */
document.querySelectorAll('[data-scene]').forEach((btn) => {
	btn.addEventListener('click', () => {
		audio.resume();
		actions.setScene(btn.dataset.scene);
	});
});
document.querySelectorAll('[data-level]').forEach((btn) => {
	btn.addEventListener('click', () => {
		audio.resume();
		actions.setIntensity(Number(btn.dataset.level));
	});
});

$('btnCalm').addEventListener('click', () => { audio.resume(); actions.goCalm(); });
$('btnPauseWalls').addEventListener('click', () => actions.toggleWalls());
$('btnSound').addEventListener('click', () => actions.toggleSound());
$('btnHeartbeat').addEventListener('click', () => actions.toggleHeartbeat());
$('btnVR').addEventListener('click', () => startXR('vr'));
$('btnAR').addEventListener('click', () => startXR('ar'));

function openJournalModal() {
	const targetId = appState.sceneId === 'calm' ? appState.lastExposureSceneId : appState.sceneId;
	const sc = SCENE_CATALOG[targetId] || SCENE_CATALOG.elevator;
	const sel = $('fScene');
	for (const opt of sel.options) {
		if (opt.value.startsWith(sc.num)) sel.value = opt.value;
	}
	journal.renderList($('journalList'));
	$('journalModal').hidden = false;
}
function closeJournalModal() {
	$('journalModal').hidden = true;
}

$('btnOpenJournal').addEventListener('click', openJournalModal);
$('btnCloseJournal').addEventListener('click', closeJournalModal);
$('fSuds').addEventListener('input', () => {
	$('fSudsVal').textContent = $('fSuds').value;
});

$('journalForm').addEventListener('submit', (e) => {
	e.preventDefault();
	const checkedSymptoms = Array.from(document.querySelectorAll('#symptomChecks input:checked')).map((i) => i.value);
	const checkedRelief = Array.from(document.querySelectorAll('#reliefChecks input:checked')).map((i) => i.value);
	const dur = appState.sceneId === 'calm' ? appState.lastExposureDurationSec : currentElapsedSec();

	journal.addEntry({
		personName: $('fPerson').value,
		sceneTitle: $('fScene').value,
		mode: appState.mode,
		intensityLevel: appState.intensity,
		exposureSeconds: dur,
		anxietySuds: Number($('fSuds').value),
		aftermathDuration: $('fAftermath').value,
		symptoms: checkedSymptoms,
		thoughts: $('fThoughts').value,
		reliefActions: checkedRelief,
		notes: $('fNotes').value
	});

	$('fThoughts').value = '';
	$('fNotes').value = '';
	document.querySelectorAll('#symptomChecks input:checked, #reliefChecks input:checked').forEach((i) => { i.checked = false; });
	journal.renderList($('journalList'));
});

$('btnExportTxt').addEventListener('click', () => {
	const txt = journal.buildSpecialistReportText();
	const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `Informe_Claustrofobia_${new Date().toISOString().slice(0, 10)}.txt`;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('btnCopyReport').addEventListener('click', async () => {
	const txt = journal.buildSpecialistReportText();
	try {
		await navigator.clipboard.writeText(txt);
		$('btnCopyReport').textContent = '✓ Copiado al portapapeles';
		setTimeout(() => { $('btnCopyReport').textContent = '📋 Copiar Informe'; }, 1800);
	} catch { /* sin permiso portapapeles */ }
});

$('btnPrintReport').addEventListener('click', () => window.print());
$('btnClearJournal').addEventListener('click', () => {
	journal.clearAll();
	journal.renderList($('journalList'));
});

window.addEventListener('resize', () => {
	camera.aspect = window.innerWidth / window.innerHeight;
	camera.updateProjectionMatrix();
	renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ------------------------------------------------------------------ */
/*  Detección WebXR y Bucle Principal                                  */
/* ------------------------------------------------------------------ */
async function detectWebXR() {
	if (!window.isSecureContext) {
		$('xrStatus').textContent = 'WebXR (VR / AR) requiere abrir la página por HTTPS seguro (https://claustrofobia.deft.work/).';
		return;
	}
	if (!navigator.xr) {
		$('xrStatus').textContent = 'Modo 3D activo · Abre https://claustrofobia.deft.work/ en Meta Quest Browser para VR y AR.';
		return;
	}
	const check = (m) => Promise.race([
		navigator.xr.isSessionSupported(m).catch(() => false),
		new Promise((r) => setTimeout(() => r(null), 3500))
	]);
	const [vr, ar] = await Promise.all([check('immersive-vr'), check('immersive-ar')]);
	$('btnVR').disabled = vr === false;
	$('btnAR').disabled = ar === false;
	if (vr || ar) {
		$('xrStatus').textContent = 'Visor WebXR listo · Pulsa Botón B/Y en tus mandos para Aire Libre instantáneo.';
	} else {
		$('xrStatus').textContent = 'Vista 3D activa · Para entrar en VR o Portal AR ábrelo desde Meta Quest Browser.';
	}
}

let lastT = performance.now();
let lastTimerDom = 0;
let frameCount = 0;

function animate(now) {
	const dt = Math.min(0.1, (now - lastT) / 1000);
	lastT = now;

	if (xrSession) {
		if (needsConsolePlace && ++placeFrames > 5) {
			const head = camera.getWorldPosition(tmpV);
			// Centrar el recinto alrededor de la posición inicial del usuario en la sala
			scenes.root.position.set(head.x, 0, head.z);
			summonSafetyConsole();
			needsConsolePlace = false;
		}
		updateXRInputs();
	} else {
		controls.update();
		if (appState.sceneId === 'insects' && frameCount % 3 === 0) {
			// Si no mueve el ratón, la linterna acompaña suavemente hacia donde mira la cámara
			camera.getWorldDirection(tmpDir);
			scenes.setFlashlightPose(camera.position, tmpDir.lerp(scenes.flashlightDir, 0.75));
		}
	}

	const elapsed = currentElapsedSec();
	const timerStr = formatTimer(elapsed);
	if (now - lastTimerDom > 250) {
		lastTimerDom = now;
		$('timerReadout').textContent = timerStr;
	}

	scenes.update(dt, camera);
	audio.updateListener(camera);
	safetyConsole.update({
		sceneId: appState.sceneId,
		intensity: appState.intensity,
		soundOn: audio.enabled,
		wallsPaused: scenes.shrinkingPaused,
		timerText: timerStr
	}, now);

	renderer.render(scene, camera);
	frameCount++;
	if (frameCount === 3) {
		document.documentElement.setAttribute('data-frames-ok', '1');
		$('loading')?.remove();
	}
}

syncUI();
detectWebXR();
renderer.setAnimationLoop(animate);

window.__claustro = { appState, actions, scenes, audio, journal };
