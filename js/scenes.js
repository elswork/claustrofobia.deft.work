/**
 * scenes.js — Gestor de las 4 Escenas Inmersivas VR / AR Passthrough / 3D + Santuario de Calma
 * para claustrofobia.deft.work.
 *
 * Escenas incluidas:
 *   1. 'elevator'  — Ascensor metálico bloqueado entre plantas (con puertas correderas, fallo B2 y parpadeo).
 *   2. 'tunnel'    — Conducto / Tubo cilíndrico angosto (tipo resonancia / galería subterránea sin retorno).
 *   3. 'shrinking' — Cuarto ciego cuyos muros de hormigón y techo avanzan reduciendo el espacio vital
 *                    (en AR Passthrough, los muros cierran literalmente la habitación real del usuario).
 *   4. 'insects'   — Hueco subterráneo cerrado con tablones húmedos, bombilla inestable, linterna interactiva
 *                    y hasta 180 insectos 3D articulados (InstancedMesh) por suelo, paredes y techo.
 *   5. 'calm'      — Santuario instantáneo «Aire Libre y Calma» con horizonte despejado y esfera 3D de
 *                    respiración vagal guiada (4 s inhalar · 4 s sostener · 6 s exhalar).
 */

import * as THREE from 'three';

export const SCENE_CATALOG = {
	elevator: {
		id: 'elevator',
		num: '01',
		title: 'Ascensor Bloqueado',
		shortTitle: 'Ascensor',
		icon: '🛗',
		subtitle: 'Cabina detenida entre plantas · fallo eléctrico e imposibilidad de abrir puertas',
		defaultEyeY: 1.58
	},
	tunnel: {
		id: 'tunnel',
		num: '02',
		title: 'Túnel / Tubo Angosto',
		shortTitle: 'Túnel',
		icon: '🕳️',
		subtitle: 'Conducto cilíndrico estrecho de anillos fríos · techo y paredes a centímetros del rostro',
		defaultEyeY: 1.25
	},
	shrinking: {
		id: 'shrinking',
		num: '03',
		title: 'Muros que se Estrechan',
		shortTitle: 'Muros',
		icon: '🧱',
		subtitle: 'Cuarto ciego de hormigón que reduce su anchura (en AR encoge tu propia habitación real)',
		defaultEyeY: 1.56
	},
	insects: {
		id: 'insects',
		num: '04',
		title: 'Hueco Cerrado con Bichos',
		shortTitle: 'Bichos',
		icon: '🪳',
		subtitle: 'Cámara angosta húmeda con bombilla oscilante, linterna en mano e insectos en suelo, muros y techo',
		defaultEyeY: 1.42
	},
	calm: {
		id: 'calm',
		num: '00',
		title: 'Aire Libre y Calma',
		shortTitle: 'Calma',
		icon: '🌿',
		subtitle: 'Espacio abierto despejado con horizonte sereno y guía de respiración 4-4-6 para aliviar la ansiedad',
		defaultEyeY: 1.60
	}
};

const TAU = Math.PI * 2;
const SANS = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

/* ------------------------------------------------------------------ */
/*  Generadores de texturas PBR procedurales (0 descargas externas)    */
/* ------------------------------------------------------------------ */
function makeCanvas(w, h) {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
}

function brushedSteelTexture() {
	const c = makeCanvas(512, 512), ctx = c.getContext('2d');
	const g = ctx.createLinearGradient(0, 0, 512, 0);
	g.addColorStop(0, '#5a6068');
	g.addColorStop(0.5, '#7c848e');
	g.addColorStop(1, '#555b63');
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, 512, 512);

	for (let i = 0; i < 900; i++) {
		const x = Math.random() * 512;
		const a = 0.04 + Math.random() * 0.09;
		ctx.strokeStyle = i % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(18,22,28,${a})`;
		ctx.lineWidth = 0.8 + Math.random() * 1.4;
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x + (Math.random() - 0.5) * 3, 512);
		ctx.stroke();
	}
	// Rozaduras horizontales de uso
	for (let i = 0; i < 45; i++) {
		const y = Math.random() * 512;
		ctx.strokeStyle = 'rgba(25,28,32,0.18)';
		ctx.lineWidth = 1 + Math.random() * 2;
		ctx.beginPath();
		ctx.moveTo(Math.random() * 200, y);
		ctx.lineTo(250 + Math.random() * 260, y + (Math.random() - 0.5) * 6);
		ctx.stroke();
	}
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	return t;
}

function concreteTexture(withStencils = false) {
	const c = makeCanvas(512, 512), ctx = c.getContext('2d');
	ctx.fillStyle = '#4c4f52';
	ctx.fillRect(0, 0, 512, 512);

	let seed = 42;
	const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
	const img = ctx.getImageData(0, 0, 512, 512), d = img.data;
	for (let i = 0; i < d.length; i += 4) {
		const n = (rnd() - 0.5) * 38;
		d[i] = Math.max(0, Math.min(255, d[i] + n));
		d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
		d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.95));
	}
	ctx.putImageData(img, 0, 0);

	// Juntas de encofrado industrial y orificios de tirantes
	ctx.strokeStyle = 'rgba(22, 24, 26, 0.55)';
	ctx.lineWidth = 3;
	for (const y of [128, 256, 384]) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(512, y);
		ctx.stroke();
	}
	for (const x of [256]) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, 512);
		ctx.stroke();
	}
	ctx.fillStyle = 'rgba(16, 18, 20, 0.72)';
	for (const y of [64, 192, 320, 448]) {
		for (const x of [96, 416]) {
			ctx.beginPath();
			ctx.arc(x, y, 6, 0, TAU);
			ctx.fill();
		}
	}

	if (withStencils) {
		ctx.fillStyle = 'rgba(235, 168, 68, 0.32)';
		ctx.font = `700 28px ${SANS}`;
		ctx.textAlign = 'center';
		ctx.fillText('ZONA CERRADA · PRECAUCIÓN', 256, 232);
	}

	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	return t;
}

function dampPlankTexture() {
	const c = makeCanvas(512, 512), ctx = c.getContext('2d');
	ctx.fillStyle = '#2b1e14';
	ctx.fillRect(0, 0, 512, 512);

	// Tablones horizontales oscuros con humedad
	for (let p = 0; p < 6; p++) {
		const y0 = (p * 512) / 6;
		const h = 512 / 6;
		ctx.fillStyle = p % 2 === 0 ? '#2f2116' : '#261a11';
		ctx.fillRect(0, y0, 512, h - 3);
		ctx.fillStyle = '#0e0905';
		ctx.fillRect(0, y0 + h - 3, 512, 3);

		for (let v = 0; v < 26; v++) {
			const y = y0 + Math.random() * (h - 5);
			ctx.strokeStyle = v % 3 === 0 ? 'rgba(12,7,3,0.38)' : 'rgba(78,54,34,0.18)';
			ctx.lineWidth = 1 + Math.random() * 2.2;
			ctx.beginPath();
			for (let x = 0; x <= 512; x += 32) {
				ctx.lineTo(x, y + Math.sin(x * 0.03 + v) * 2.4);
			}
			ctx.stroke();
		}
	}

	// Manchas oscuras de humedad subterránea
	for (let k = 0; k < 18; k++) {
		const x = Math.random() * 512, y = Math.random() * 512, r = 30 + Math.random() * 80;
		const g = ctx.createRadialGradient(x, y, 2, x, y, r);
		g.addColorStop(0, 'rgba(8, 12, 8, 0.52)');
		g.addColorStop(1, 'rgba(8, 12, 8, 0)');
		ctx.fillStyle = g;
		ctx.fillRect(x - r, y - r, r * 2, r * 2);
	}

	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	return t;
}

function elevatorPanelTexture(alarmBlink = false) {
	const c = makeCanvas(256, 640), ctx = c.getContext('2d');
	ctx.fillStyle = '#2d3138';
	ctx.fillRect(0, 0, 256, 640);
	ctx.strokeStyle = '#6c737d';
	ctx.lineWidth = 6;
	ctx.strokeRect(6, 6, 244, 628);

	// Pantalla LED digital bloqueada en rojo
	ctx.fillStyle = '#090b10';
	ctx.fillRect(32, 36, 192, 112);
	ctx.fillStyle = alarmBlink ? '#ff3b2f' : '#b81d13';
	ctx.font = `700 54px monospace`;
	ctx.textAlign = 'center';
	ctx.fillText('B2', 128, 102);
	ctx.font = `700 18px ${SANS}`;
	ctx.fillText(alarmBlink ? 'BLOQUEADO' : 'SIN SEÑAL', 128, 134);

	// Placa de carga máxima
	ctx.fillStyle = '#9aa3ae';
	ctx.font = `600 14px ${SANS}`;
	ctx.fillText('CARGA MÁX. 300 KG · 4 PERS.', 128, 182);

	// Botones circulares
	const btns = [
		['3', 240, false],
		['2', 310, false],
		['1', 380, false],
		['0', 450, true],
		['◀▶ ABRIR', 525, true],
		['🔔 ALARMA', 590, alarmBlink]
	];
	for (const [label, y, lit] of btns) {
		ctx.beginPath();
		ctx.arc(128, y, 24, 0, TAU);
		ctx.fillStyle = lit ? 'rgba(255, 92, 64, 0.32)' : '#1b1f26';
		ctx.fill();
		ctx.lineWidth = 3;
		ctx.strokeStyle = lit ? '#ff6a4d' : '#7b838e';
		ctx.stroke();

		ctx.fillStyle = lit ? '#ffd4c9' : '#d2d7de';
		ctx.font = `700 ${label.length > 2 ? 13 : 20}px ${SANS}`;
		ctx.fillText(label, 128, y + 6);
	}

	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	return t;
}

/* ------------------------------------------------------------------ */
/*  Geometría unificada de Insecto 3D (cuerpo + cabeza + 6 patas)      */
/* ------------------------------------------------------------------ */
function buildBugGeometry() {
	// Construimos un escarabajo/cucaracha quitinosa detallada fusionando vértices en un BufferGeometry único
	const parts = [];
	const pushBox = (w, h, l, ox, oy, oz, rx = 0, ry = 0, rz = 0) => {
		const g = new THREE.BoxGeometry(w, h, l);
		const e = new THREE.Euler(rx, ry, rz);
		const m = new THREE.Matrix4().makeRotationFromEuler(e).setPosition(ox, oy, oz);
		g.applyMatrix4(m);
		parts.push(g);
	};

	// Abdomen ovalado y tórax
	const abd = new THREE.SphereGeometry(0.014, 10, 8);
	abd.scale(0.82, 0.42, 1.55);
	abd.translate(0, 0.008, -0.006);
	parts.push(abd);

	const thx = new THREE.SphereGeometry(0.0095, 8, 6);
	thx.scale(0.88, 0.48, 0.95);
	thx.translate(0, 0.008, 0.015);
	parts.push(thx);

	// 6 patas articuladas + 2 antenas largas delanteras
	for (const side of [-1, 1]) {
		for (const [zOff, yaw] of [[0.014, 0.55], [0.001, 0.0], [-0.014, -0.58]]) {
			pushBox(0.024, 0.0022, 0.0024, side * 0.016, 0.004, zOff, 0, side * yaw, -side * 0.28);
		}
		// Antenas
		pushBox(0.0016, 0.0016, 0.028, side * 0.006, 0.009, 0.032, -0.15, side * 0.35, 0);
	}

	// Fusionar atributos position y normal
	let totalVerts = 0;
	let totalIdx = 0;
	for (const p of parts) {
		totalVerts += p.attributes.position.count;
		totalIdx += p.index ? p.index.count : p.attributes.position.count;
	}
	const pos = new Float32Array(totalVerts * 3);
	const nor = new Float32Array(totalVerts * 3);
	const idx = new Uint16Array(totalIdx);
	let vOff = 0, iOff = 0;
	for (const p of parts) {
		pos.set(p.attributes.position.array, vOff * 3);
		nor.set(p.attributes.normal.array, vOff * 3);
		if (p.index) {
			for (let k = 0; k < p.index.count; k++) idx[iOff + k] = p.index.array[k] + vOff;
			iOff += p.index.count;
		}
		vOff += p.attributes.position.count;
	}
	const merged = new THREE.BufferGeometry();
	merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
	merged.setIndex(new THREE.BufferAttribute(idx, 1));
	return merged;
}

/* ------------------------------------------------------------------ */
/*  Gestor Principal de las 4 Escenas + Santuario                      */
/* ------------------------------------------------------------------ */
export class ClaustroSceneManager {
	constructor(scene, audio) {
		this.scene = scene;
		this.audio = audio;

		this.activeId = 'elevator';
		this.intensity = 2; // 1..5
		this.isAR = false;
		this.clock = 0;
		this.shrinkingPaused = false;

		this.root = new THREE.Group();
		this.scene.add(this.root);

		this.texSteel = brushedSteelTexture();
		this.texConcrete = concreteTexture(true);
		this.texPlainConcrete = concreteTexture(false);
		this.texWood = dampPlankTexture();

		this.groups = {};
		this.buildElevatorScene();
		this.buildTunnelScene();
		this.buildShrinkingScene();
		this.buildInsectsScene();
		this.buildCalmSanctuary();

		this._dummy = new THREE.Object3D();
		this._vA = new THREE.Vector3();
		this._vB = new THREE.Vector3();
		this.flashlightPos = new THREE.Vector3(0, 1.38, 0.1);
		this.flashlightDir = new THREE.Vector3(0, -0.15, -1).normalize();

		this.setScene('elevator');
	}

	/* ---------------- 1. Ascensor Bloqueado ---------------- */
	buildElevatorScene() {
		const g = new THREE.Group();
		g.visible = false;
		this.root.add(g);
		this.groups.elevator = g;

		const steelMat = new THREE.MeshStandardMaterial({
			map: this.texSteel,
			metalness: 0.82,
			roughness: 0.34
		});
		const darkFloorMat = new THREE.MeshStandardMaterial({
			color: 0x1b1d22,
			roughness: 0.88,
			metalness: 0.12
		});
		const shaftMat = new THREE.MeshStandardMaterial({
			map: this.texPlainConcrete,
			roughness: 0.92,
			metalness: 0.08
		});

		this.elevCabin = new THREE.Group();
		g.add(this.elevCabin);

		// Suelo de goma estriada y techo metálico
		this.elevFloor = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), darkFloorMat);
		this.elevFloor.rotation.x = -Math.PI / 2;
		this.elevCabin.add(this.elevFloor);

		const ceil = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), steelMat);
		ceil.rotation.x = Math.PI / 2;
		ceil.position.y = 2.22;
		this.elevCabin.add(ceil);

		// Panel difusor fluorescente en el techo
		this.elevLampMat = new THREE.MeshBasicMaterial({ color: 0xeaf4ff });
		const diffuser = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), this.elevLampMat);
		diffuser.rotation.x = Math.PI / 2;
		diffuser.position.y = 2.215;
		this.elevCabin.add(diffuser);

		this.elevLight = new THREE.PointLight(0xdceeff, 1.6, 4.2, 1.6);
		this.elevLight.position.set(0, 2.08, 0);
		this.elevCabin.add(this.elevLight);

		this.elevRedLight = new THREE.PointLight(0xff2e1f, 0.15, 2.6, 1.5);
		this.elevRedLight.position.set(0.42, 1.48, -0.42);
		this.elevCabin.add(this.elevRedLight);

		// Paredes trasera, izquierda y derecha + pasamanos tubular
		this.elevBack = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.24), steelMat);
		this.elevBack.position.set(0, 1.12, 0.62);
		this.elevBack.rotation.y = Math.PI;

		this.elevLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.24), steelMat);
		this.elevLeft.position.set(-0.62, 1.12, 0);
		this.elevLeft.rotation.y = Math.PI / 2;

		this.elevRight = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.24), steelMat);
		this.elevRight.position.set(0.62, 1.12, 0);
		this.elevRight.rotation.y = -Math.PI / 2;
		this.elevCabin.add(this.elevBack, this.elevLeft, this.elevRight);

		// Espejo oscuro empañado en pared trasera para acentuar el encierro
		const mirror = new THREE.Mesh(
			new THREE.PlaneGeometry(0.76, 1.05),
			new THREE.MeshStandardMaterial({ color: 0x222a34, metalness: 0.95, roughness: 0.14 })
		);
		mirror.position.set(0, 1.42, 0.614);
		mirror.rotation.y = Math.PI;
		this.elevCabin.add(mirror);

		// Pasamanos metálico perimetral
		const railMat = new THREE.MeshStandardMaterial({ color: 0xbac2cc, metalness: 0.92, roughness: 0.2 });
		for (const [rx, rz, rotY] of [[0, 0.57, 0], [-0.57, 0, Math.PI / 2]]) {
			const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.96, 14), railMat);
			bar.rotation.z = Math.PI / 2;
			bar.rotation.y = rotY;
			bar.position.set(rx, 0.92, rz);
			this.elevCabin.add(bar);
		}

		// Puertas correderas frontales + muro crudo del hueco tras la rendija bloqueada
		this.elevShaftWall = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), shaftMat);
		this.elevShaftWall.position.set(0, 1.2, -0.74);
		this.elevCabin.add(this.elevShaftWall);

		this.elevDoorL = new THREE.Mesh(new THREE.BoxGeometry(0.66, 2.22, 0.035), steelMat);
		this.elevDoorR = new THREE.Mesh(new THREE.BoxGeometry(0.66, 2.22, 0.035), steelMat);
		this.elevDoorL.position.set(-0.33, 1.11, -0.62);
		this.elevDoorR.position.set(0.33, 1.11, -0.62);
		this.elevCabin.add(this.elevDoorL, this.elevDoorR);
		this.elevDoorGap = 0.36; // empieza entreabierto y se cierra de golpe

		// Botonera interactiva con LED B2 BLOQUEADO
		this.elevPanelTexA = elevatorPanelTexture(false);
		this.elevPanelTexB = elevatorPanelTexture(true);
		this.elevPanelMat = new THREE.MeshBasicMaterial({ map: this.elevPanelTexB });
		this.elevPanelMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.55), this.elevPanelMat);
		this.elevPanelMesh.position.set(0.42, 1.28, -0.598);
		this.elevPanelMesh.name = 'elevator-panel';
		this.elevCabin.add(this.elevPanelMesh);
	}

	/* ---------------- 2. Túnel / Tubo Estrecho ---------------- */
	buildTunnelScene() {
		const g = new THREE.Group();
		g.visible = false;
		this.root.add(g);
		this.groups.tunnel = g;

		this.tunnelWrap = new THREE.Group();
		this.tunnelWrap.position.set(0, 1.25, 0);
		g.add(this.tunnelWrap);

		const tubeTex = concreteTexture(false);
		tubeTex.repeat.set(4, 14);
		const wallMat = new THREE.MeshStandardMaterial({
			map: tubeTex,
			roughness: 0.84,
			metalness: 0.22,
			side: THREE.BackSide
		});

		// Cilindro principal envolvente (escala radial según intensidad)
		this.tunnelCylinder = new THREE.Mesh(
			new THREE.CylinderGeometry(1.0, 1.0, 15.0, 36, 1, true),
			wallMat
		);
		this.tunnelCylinder.rotation.x = Math.PI / 2;
		this.tunnelCylinder.position.z = -3.5;
		this.tunnelWrap.add(this.tunnelCylinder);

		// Tapas oscuras de fondo (en AR se ocultan para dejar un lejano punto de luz real)
		const capMat = new THREE.MeshBasicMaterial({ color: 0x040609 });
		this.tunnelCapFront = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), capMat);
		this.tunnelCapFront.position.z = -10.9;
		this.tunnelCapBack = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), capMat);
		this.tunnelCapBack.position.z = 3.9;
		this.tunnelCapBack.rotation.y = Math.PI;
		this.tunnelWrap.add(this.tunnelCapFront, this.tunnelCapBack);

		// Costillas estructurales y anillos LED fríos a lo largo del conducto
		this.tunnelRings = [];
		const ribMat = new THREE.MeshStandardMaterial({ color: 0x262b32, metalness: 0.72, roughness: 0.4 });
		for (let i = 0; i < 15; i++) {
			const z = 3.2 - i * 0.95;
			const rib = new THREE.Mesh(new THREE.TorusGeometry(0.985, 0.032, 10, 36), ribMat);
			rib.position.z = z;
			this.tunnelWrap.add(rib);

			const ledMat = new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.75 });
			const led = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.008, 8, 36, Math.PI * 1.25), ledMat);
			led.rotation.z = -Math.PI * 0.125;
			led.position.z = z + 0.04;
			this.tunnelWrap.add(led);
			this.tunnelRings.push({ rib, led, mat: ledMat, idx: i });
		}

		// Tuberías oxidadas superiores rozando la cabeza
		const pipeMat = new THREE.MeshStandardMaterial({ color: 0x4a382b, metalness: 0.65, roughness: 0.55 });
		for (const xOff of [-0.22, 0.24]) {
			const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 15.0, 12), pipeMat);
			pipe.rotation.x = Math.PI / 2;
			pipe.position.set(xOff, 0.88, -3.5);
			this.tunnelWrap.add(pipe);
		}

		this.tunnelLightA = new THREE.PointLight(0x9bd4ff, 1.15, 5.5, 1.5);
		this.tunnelLightA.position.set(0, 0.45, -0.4);
		this.tunnelLightB = new THREE.PointLight(0x6ea8d6, 0.85, 7.0, 1.5);
		this.tunnelLightB.position.set(0, 0.45, -4.5);
		this.tunnelWrap.add(this.tunnelLightA, this.tunnelLightB);
	}

	/* ---------------- 3. Cuarto sin Ventanas cuyos Muros se Estrechan ---------------- */
	buildShrinkingScene() {
		const g = new THREE.Group();
		g.visible = false;
		this.root.add(g);
		this.groups.shrinking = g;

		const wallTex = concreteTexture(true);
		wallTex.repeat.set(2, 2);
		const wallMat = new THREE.MeshStandardMaterial({
			map: wallTex,
			roughness: 0.88,
			metalness: 0.12
		});
		const floorMat = new THREE.MeshStandardMaterial({
			map: this.texPlainConcrete,
			roughness: 0.92,
			metalness: 0.08
		});

		this.shrinkFloor = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), floorMat);
		this.shrinkFloor.rotation.x = -Math.PI / 2;
		g.add(this.shrinkFloor);

		this.shrinkCeiling = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 4.2), wallMat);
		this.shrinkCeiling.position.y = 2.48;
		g.add(this.shrinkCeiling);

		// 4 muros macizos móviles (N, S, O, E)
		const wallGeo = new THREE.BoxGeometry(4.2, 2.8, 0.36);
		this.wallN = new THREE.Mesh(wallGeo, wallMat);
		this.wallS = new THREE.Mesh(wallGeo, wallMat);
		this.wallW = new THREE.Mesh(wallGeo, wallMat);
		this.wallW.rotation.y = Math.PI / 2;
		this.wallE = new THREE.Mesh(wallGeo, wallMat);
		this.wallE.rotation.y = Math.PI / 2;
		for (const w of [this.wallN, this.wallS, this.wallW, this.wallE]) {
			w.position.y = 1.38;
			g.add(w);
		}

		// Lámpara industrial enjaulada en el techo móvil
		this.shrinkLight = new THREE.PointLight(0xfff0d8, 1.55, 5.2, 1.5);
		this.shrinkLight.position.set(0, 2.25, 0);
		g.add(this.shrinkLight);

		this.shrinkBulbMat = new THREE.MeshBasicMaterial({ color: 0xffefc8 });
		this.shrinkBulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), this.shrinkBulbMat);
		this.shrinkBulb.position.set(0, 2.32, 0);
		g.add(this.shrinkBulb);

		this.currentHalfSpan = 1.65;
		this.targetHalfSpan = 1.35;
	}

	/* ---------------- 4. Hueco Cerrado con Bichos ---------------- */
	buildInsectsScene() {
		const g = new THREE.Group();
		g.visible = false;
		this.root.add(g);
		this.groups.insects = g;

		const woodTex = this.texWood;
		woodTex.repeat.set(2, 2);
		const woodMat = new THREE.MeshStandardMaterial({
			map: woodTex,
			roughness: 0.86,
			metalness: 0.08
		});

		this.cellarBox = new THREE.Group();
		g.add(this.cellarBox);

		// Construimos las 6 caras interiores para que en AR se pueda transparentar sutilmente el suelo si se desea
		this.cellarFloor = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), woodMat);
		this.cellarFloor.rotation.x = -Math.PI / 2;
		this.cellarCeil = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), woodMat);
		this.cellarCeil.rotation.x = Math.PI / 2;
		this.cellarCeil.position.y = 2.02;

		this.cellarWalls = [];
		const dirs = [
			[0, 1.01, -0.72, 0],
			[0, 1.01, 0.72, Math.PI],
			[-0.72, 1.01, 0, Math.PI / 2],
			[0.72, 1.01, 0, -Math.PI / 2]
		];
		for (const [x, y, z, ry] of dirs) {
			const w = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.06), woodMat);
			w.position.set(x, y, z);
			w.rotation.y = ry;
			this.cellarBox.add(w);
			this.cellarWalls.push(w);
		}
		this.cellarBox.add(this.cellarFloor, this.cellarCeil);

		// Bombilla desnuda colgando de un cable que oscila
		this.bulbPivot = new THREE.Group();
		this.bulbPivot.position.set(0, 2.02, -0.08);
		g.add(this.bulbPivot);

		const cord = new THREE.Mesh(
			new THREE.CylinderGeometry(0.005, 0.005, 0.34, 8),
			new THREE.MeshBasicMaterial({ color: 0x111111 })
		);
		cord.position.y = -0.17;
		this.bulbGlassMat = new THREE.MeshBasicMaterial({ color: 0xffd584 });
		const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), this.bulbGlassMat);
		bulb.position.y = -0.35;
		this.cellarBulbLight = new THREE.PointLight(0xffb85c, 0.72, 3.0, 1.8);
		this.cellarBulbLight.position.y = -0.36;
		this.bulbPivot.add(cord, bulb, this.cellarBulbLight);

		// Linterna interactiva de mano / mirada (SpotLight focalizado)
		this.flashlight = new THREE.SpotLight(0xf2f7ff, 2.6, 4.5, 0.44, 0.48, 1.4);
		this.flashlight.position.set(0.15, 1.32, 0.15);
		this.flashlightTarget = new THREE.Object3D();
		this.flashlightTarget.position.set(0, 1.1, -0.7);
		g.add(this.flashlight, this.flashlightTarget);
		this.flashlight.target = this.flashlightTarget;

		// InstancedMesh de hasta 180 insectos 3D con brillo quitinoso realista bajo la linterna
		this.maxBugs = 180;
		const bugGeo = buildBugGeometry();
		const bugMat = new THREE.MeshStandardMaterial({
			color: 0x241409,
			metalness: 0.48,
			roughness: 0.24
		});
		this.bugMesh = new THREE.InstancedMesh(bugGeo, bugMat, this.maxBugs);
		this.bugMesh.frustumCulled = false;
		g.add(this.bugMesh);

		// Semillas cinemáticas de cada insecto sobre las 6 caras (0=suelo, 1..4=paredes, 5=techo)
		this.bugs = [];
		for (let i = 0; i < this.maxBugs; i++) {
			const surface = i < 24 ? i % 5 : i % 6; // Techo aparece a partir de intensidades medias/altas
			this.bugs.push({
				surface,
				u: (Math.random() - 0.5) * 1.25,
				v: (Math.random() - 0.5) * 1.65,
				heading: Math.random() * TAU,
				speed: 0.14 + Math.random() * 0.28,
				turnRate: (Math.random() - 0.5) * 3.5,
				scale: 0.78 + Math.random() * 0.65,
				phase: Math.random() * TAU,
				pauseTimer: Math.random() * 2.0
			});
		}
	}

	/* ---------------- 5. Santuario «Aire Libre y Calma» ---------------- */
	buildCalmSanctuary() {
		const g = new THREE.Group();
		g.visible = false;
		this.root.add(g);
		this.groups.calm = g;

		// Cúpula celeste abierta y serena (se oculta en AR para devolver la visión limpia de la sala real)
		const skyGeo = new THREE.SphereGeometry(26, 32, 24);
		this.calmSkyMat = new THREE.ShaderMaterial({
			side: THREE.BackSide,
			uniforms: { uTime: { value: 0 } },
			vertexShader: /* glsl */ `
				varying vec3 vPos;
				void main() {
					vPos = position;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`,
			fragmentShader: /* glsl */ `
				uniform float uTime;
				varying vec3 vPos;
				void main() {
					float h = clamp(normalize(vPos).y, -0.2, 1.0);
					vec3 horizon = vec3(0.08, 0.26, 0.34);
					vec3 zenith = vec3(0.02, 0.07, 0.16);
					vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.75, h));
					float aurora = smoothstep(0.15, 0.55, h) * (1.0 - smoothstep(0.55, 0.9, h));
					col += vec3(0.12, 0.58, 0.48) * aurora * (0.28 + 0.12 * sin(vPos.x * 0.18 + uTime * 0.4));
					gl_FragColor = vec4(col, 1.0);
				}
			`
		});
		this.calmSky = new THREE.Mesh(skyGeo, this.calmSkyMat);
		g.add(this.calmSky);

		// Plataforma circular abierta sobre agua serena
		this.calmDeck = new THREE.Mesh(
			new THREE.CylinderGeometry(2.4, 2.5, 0.06, 48),
			new THREE.MeshStandardMaterial({ color: 0x1b2b34, roughness: 0.65, metalness: 0.2 })
		);
		this.calmDeck.position.y = -0.03;
		g.add(this.calmDeck);

		const calmLight = new THREE.HemisphereLight(0x9ef5e0, 0x10202c, 1.35);
		g.add(calmLight);

		// Esfera 3D de Respiración Guiada 4-4-6 frente al usuario
		this.breathGroup = new THREE.Group();
		this.breathGroup.position.set(0, 1.48, -1.65);
		g.add(this.breathGroup);

		this.breathOrb = new THREE.Mesh(
			new THREE.SphereGeometry(0.22, 32, 24),
			new THREE.MeshStandardMaterial({
				color: 0x56f0c8,
				emissive: 0x1c9e82,
				emissiveIntensity: 0.65,
				transparent: true,
				opacity: 0.86,
				roughness: 0.18
			})
		);
		this.breathHalo = new THREE.Mesh(
			new THREE.RingGeometry(0.30, 0.325, 48),
			new THREE.MeshBasicMaterial({
				color: 0x9effe4,
				side: THREE.DoubleSide,
				transparent: true,
				opacity: 0.65
			})
		);
		this.breathGroup.add(this.breathOrb, this.breathHalo);

		// Etiqueta flotante de fase respiratoria
		this.breathCanvas = makeCanvas(512, 128);
		this.breathTex = new THREE.CanvasTexture(this.breathCanvas);
		this.breathTex.colorSpace = THREE.SRGBColorSpace;
		this.breathSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.breathTex, transparent: true }));
		this.breathSprite.scale.set(0.82, 0.205, 1);
		this.breathSprite.position.y = -0.44;
		this.breathGroup.add(this.breathSprite);
		this.lastBreathLabel = '';
	}

	drawBreathPrompt(label, sub) {
		if (this.lastBreathLabel === label) return;
		this.lastBreathLabel = label;
		const c = this.breathCanvas, ctx = c.getContext('2d');
		ctx.clearRect(0, 0, c.width, c.height);
		ctx.fillStyle = 'rgba(8, 26, 32, 0.78)';
		ctx.strokeStyle = 'rgba(110, 245, 208, 0.65)';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.roundRect(8, 10, c.width - 16, c.height - 20, 24);
		ctx.fill();
		ctx.stroke();

		ctx.fillStyle = '#a8ffea';
		ctx.font = `700 30px ${SANS}`;
		ctx.textAlign = 'center';
		ctx.fillText(label, c.width / 2, 56);
		ctx.fillStyle = 'rgba(225, 248, 242, 0.85)';
		ctx.font = `500 20px ${SANS}`;
		ctx.fillText(sub, c.width / 2, 92);
		this.breathTex.needsUpdate = true;
	}

	/* ---------------- Cambios de Escena, Intensidad y Modo AR ---------------- */
	setScene(id) {
		if (!SCENE_CATALOG[id]) return;
		this.activeId = id;
		for (const [k, grp] of Object.entries(this.groups)) {
			grp.visible = k === id;
		}

		if (id === 'elevator') {
			this.elevDoorGap = 0.34; // Se cierra frente al usuario al entrar
		} else if (id === 'shrinking') {
			this.currentHalfSpan = 1.75;
			this.shrinkingPaused = false;
		}

		this.applyIntensityGeometry();
		this.applyARVisibility();
		this.audio?.setScene?.(id);
	}

	setIntensity(level) {
		this.intensity = Math.max(1, Math.min(5, Math.round(level)));
		this.applyIntensityGeometry();
		this.audio?.setIntensity?.(this.intensity);
	}

	setARMode(isAR) {
		this.isAR = !!isAR;
		this.applyARVisibility();
	}

	applyARVisibility() {
		// En AR Passthrough dejamos ver el suelo real o aperturas estratégicas para fundir el encierro con la sala real
		this.elevFloor.visible = !this.isAR;
		this.elevShaftWall.visible = !this.isAR;
		this.tunnelCapFront.visible = !this.isAR;
		this.tunnelCapBack.visible = !this.isAR;
		this.shrinkFloor.visible = !this.isAR;
		this.cellarFloor.visible = !this.isAR;
		this.calmSky.visible = !this.isAR;
		this.calmDeck.visible = !this.isAR;
	}

	applyIntensityGeometry() {
		const k = (this.intensity - 1) / 4; // 0..1

		// 1. Ascensor: reduce ligeramente su planta en niveles altos
		const cabScale = 1.04 - k * 0.26;
		this.elevCabin.scale.set(cabScale, 1.0, cabScale);

		// 2. Túnel: contrae su radio de 0.90 m (Nivel 1) a 0.45 m (Nivel 5)
		const tubeR = 0.90 - k * 0.45;
		this.tunnelWrap.scale.set(tubeR, tubeR, 1.0);

		// 3. Muros móviles: define la anchura objetivo según intensidad (de 1.60 m a 0.46 m de semiancho)
		this.targetHalfSpan = 1.60 - k * 1.14;

		// 4. Hueco con bichos: encoge ligeramente la cámara
		const boxS = 1.05 - k * 0.22;
		this.cellarBox.scale.set(boxS, 1.0 - k * 0.08, boxS);
	}

	/** Acción al pulsar la botonera del ascensor (intenta abrir 2 cm y se atasca). */
	triggerElevatorDoorTry() {
		if (this.activeId !== 'elevator') return;
		this.elevDoorGap = 0.045;
		this.audio?.playDeadButtonBeep?.();
		this.audio?.playElevatorJolt?.(0.55);
	}

	setFlashlightPose(originWorld, dirWorld) {
		if (originWorld) this.flashlightPos.copy(originWorld);
		if (dirWorld) this.flashlightDir.copy(dirWorld).normalize();
	}

	/* ---------------- Bucle Principal Fotograma a Fotograma ---------------- */
	update(dt, camera) {
		this.clock += dt;

		if (this.activeId === 'elevator') {
			this.updateElevator(dt);
		} else if (this.activeId === 'tunnel') {
			this.updateTunnel(dt);
		} else if (this.activeId === 'shrinking') {
			this.updateShrinking(dt);
		} else if (this.activeId === 'insects') {
			this.updateInsects(dt);
		} else if (this.activeId === 'calm') {
			this.updateCalm(dt, camera);
		}
	}

	updateElevator(dt) {
		// Cerrar las puertas hasta dejar apenas una rendija de 1.2 cm en niveles medios/altos
		const targetGap = this.intensity >= 3 ? 0.012 : 0.022;
		this.elevDoorGap += (targetGap - this.elevDoorGap) * Math.min(1, dt * 2.6);
		this.elevDoorL.position.x = -0.33 - this.elevDoorGap;
		this.elevDoorR.position.x = 0.33 + this.elevDoorGap;

		// Parpadeo eléctrico realista del tubo fluorescente
		const flickerProb = 0.004 + (this.intensity - 1) * 0.018;
		let flux = 1.0;
		if (Math.random() < flickerProb) {
			flux = this.intensity >= 4 ? 0.06 : 0.28;
			this.audio?.playLightFlicker?.(0, 2.15, 0);
		} else {
			flux = 0.92 + 0.08 * Math.sin(this.clock * 48.0);
		}
		this.elevLight.intensity = (1.65 - (this.intensity - 1) * 0.22) * flux;
		const cVal = Math.round(215 * flux + 25);
		this.elevLampMat.color.setRGB(cVal / 255, Math.min(1, (cVal + 12) / 255), 1.0);

		// Parpadeo de alarma B2
		const blink = Math.sin(this.clock * 5.2) > 0;
		this.elevPanelMat.map = blink ? this.elevPanelTexB : this.elevPanelTexA;
		this.elevRedLight.intensity = blink ? 0.22 + this.intensity * 0.14 : 0.04;

		// Micro-vibración mecánica ocasional de cabina colgada
		this.elevCabin.position.y = Math.sin(this.clock * 26.0) * 0.0012 * (this.intensity >= 3 ? 1 : 0);
	}

	updateTunnel() {
		const speed = 1.8 + this.intensity * 0.95;
		for (const r of this.tunnelRings) {
			const wave = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(this.clock * speed - r.idx * 0.65));
			const flicker = this.intensity >= 4 && Math.sin(this.clock * 31 + r.idx * 7) > 0.92 ? 0.12 : 1.0;
			r.mat.opacity = wave * flicker * (1.05 - this.intensity * 0.1);
		}
		this.tunnelLightA.intensity = 1.15 - (this.intensity - 1) * 0.15;
	}

	updateShrinking(dt) {
		let vel = 0;
		if (!this.shrinkingPaused) {
			// Además del objetivo por nivel, avanza lentamente un poco más en niveles altos
			const creep = Math.max(0.44, this.targetHalfSpan - Math.sin(this.clock * 0.22) * 0.05);
			const diff = creep - this.currentHalfSpan;
			const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * (0.08 + this.intensity * 0.038));
			this.currentHalfSpan += step;
			vel = Math.min(1, Math.abs(step / Math.max(dt, 1e-3)) * 4.5);
		}
		const d = this.currentHalfSpan;
		const wallHalfThick = 0.18;
		this.wallN.position.z = -(d + wallHalfThick);
		this.wallS.position.z = d + wallHalfThick;
		this.wallW.position.x = -(d + wallHalfThick);
		this.wallE.position.x = d + wallHalfThick;

		// El techo también desciende suavemente de 2.45 m a 1.88 m
		const ceilY = THREE.MathUtils.lerp(1.88, 2.46, THREE.MathUtils.clamp((d - 0.45) / 1.2, 0, 1));
		this.shrinkCeiling.position.y = ceilY + 0.09;
		this.shrinkLight.position.y = ceilY - 0.14;
		this.shrinkBulb.position.y = ceilY - 0.06;

		// Luz vira hacia ámbar de alerta conforme se cierra el espacio
		const alert = 1 - THREE.MathUtils.clamp((d - 0.5) / 1.0, 0, 1);
		this.shrinkLight.color.setRGB(1.0, 0.94 - alert * 0.36, 0.85 - alert * 0.58);
		this.audio?.setWallGrind?.(vel, d);
	}

	updateInsects(dt) {
		// Oscilación pendular de la bombilla colgante + parpadeo en niveles altos
		this.bulbPivot.rotation.z = Math.sin(this.clock * 1.85) * (0.08 + this.intensity * 0.035);
		this.bulbPivot.rotation.x = Math.cos(this.clock * 1.42) * 0.06;
		const blackout = this.intensity >= 3 && Math.sin(this.clock * 7.3) * Math.sin(this.clock * 19.1) > (0.94 - this.intensity * 0.05);
		this.cellarBulbLight.intensity = blackout ? 0.05 : 0.72 - this.intensity * 0.08;
		this.bulbGlassMat.color.setHex(blackout ? 0x3a2a14 : 0xffd584);

		// Actualizar linterna
		this.flashlight.position.copy(this.flashlightPos);
		this.flashlightTarget.position.copy(this.flashlightPos).addScaledVector(this.flashlightDir, 1.5);

		// Cantidad activa de insectos según nivel (1..5): 8, 26, 62, 118, 180
		const counts = [8, 26, 62, 118, 180];
		const activeCount = counts[this.intensity - 1];
		const sx = this.cellarBox.scale.x;
		const sy = this.cellarBox.scale.y;
		const halfW = 0.705 * sx;
		const maxH = 1.98 * sy;

		const dummy = this._dummy;
		for (let i = 0; i < this.maxBugs; i++) {
			if (i >= activeCount) {
				dummy.position.set(0, -10, 0);
				dummy.scale.setScalar(0.0001);
				dummy.updateMatrix();
				this.bugMesh.setMatrixAt(i, dummy.matrix);
				continue;
			}
			const b = this.bugs[i];
			b.pauseTimer -= dt;
			if (b.pauseTimer < -0.8) {
				b.pauseTimer = 0.2 + Math.random() * (1.8 - this.intensity * 0.25);
				b.turnRate = (Math.random() - 0.5) * 4.2;
			}
			const moving = b.pauseTimer > 0;
			if (moving) {
				const spd = b.speed * (0.75 + this.intensity * 0.24);
				b.heading += b.turnRate * dt;
				b.u += Math.cos(b.heading) * spd * dt;
				b.v += Math.sin(b.heading) * spd * dt;
			}

			// Confinar dentro del paño correspondiente y rebotar con naturalidad
			const limU = halfW - 0.05;
			const limV = b.surface === 0 || b.surface === 5 ? halfW - 0.05 : maxH * 0.46;
			if (Math.abs(b.u) > limU) {
				b.u = Math.sign(b.u) * limU;
				b.heading = Math.PI - b.heading;
			}
			if (Math.abs(b.v) > limV) {
				b.v = Math.sign(b.v) * limV;
				b.heading = -b.heading;
			}

			// Mapear (surface, u, v) a posición y orientación 3D sobre suelo, 4 muros y techo
			const wiggle = moving ? Math.sin(this.clock * 38.0 + b.phase) * 0.09 : 0;
			dummy.rotation.set(0, 0, 0);
			if (b.surface === 0) {
				// Suelo (mirando +Y arriba)
				dummy.position.set(b.u, 0.005, b.v);
				dummy.rotation.set(0, -b.heading + Math.PI / 2 + wiggle, 0);
			} else if (b.surface === 1) {
				// Pared frontal (-Z)
				dummy.position.set(b.u, maxH * 0.5 + b.v, -halfW);
				dummy.rotation.set(Math.PI / 2, 0, -b.heading + wiggle);
			} else if (b.surface === 2) {
				// Pared trasera (+Z)
				dummy.position.set(-b.u, maxH * 0.5 + b.v, halfW);
				dummy.rotation.set(-Math.PI / 2, 0, b.heading + wiggle);
			} else if (b.surface === 3) {
				// Pared izquierda (-X)
				dummy.position.set(-halfW, maxH * 0.5 + b.v, -b.u);
				dummy.rotation.set(0, 0, -Math.PI / 2);
				dummy.rotateY(-b.heading + wiggle);
			} else if (b.surface === 4) {
				// Pared derecha (+X)
				dummy.position.set(halfW, maxH * 0.5 + b.v, b.u);
				dummy.rotation.set(0, 0, Math.PI / 2);
				dummy.rotateY(-b.heading + wiggle);
			} else {
				// Techo boca abajo sobre la cabeza del usuario
				dummy.position.set(b.u, maxH, -b.v);
				dummy.rotation.set(Math.PI, b.heading + wiggle, 0);
			}
			dummy.scale.setScalar(b.scale * (0.95 + this.intensity * 0.08));
			dummy.updateMatrix();
			this.bugMesh.setMatrixAt(i, dummy.matrix);
		}
		this.bugMesh.instanceMatrix.needsUpdate = true;
	}

	updateCalm(dt, camera) {
		this.calmSkyMat.uniforms.uTime.value = this.clock;
		// Ciclo respiratorio 4 s inhalar + 4 s mantener + 6 s exhalar = 14 s
		const cyc = this.clock % 14.0;
		let sc = 1.0;
		if (cyc < 4.0) {
			const u = cyc / 4.0;
			sc = 0.72 + 0.58 * (u * u * (3 - 2 * u));
			this.drawBreathPrompt('INHALA SUAVEMENTE…', `Inspira por la nariz (${Math.ceil(4 - cyc)} s)`);
		} else if (cyc < 8.0) {
			sc = 1.30 + 0.03 * Math.sin((cyc - 4) * 3.0);
			this.drawBreathPrompt('MANTÉN EL AIRE EN CALMA', `Estás en un espacio seguro (${Math.ceil(8 - cyc)} s)`);
		} else {
			const u = (cyc - 8.0) / 6.0;
			sc = 1.30 - 0.58 * (u * u * (3 - 2 * u));
			this.drawBreathPrompt('EXHALA DESPACIO…', `Suelta toda la tensión (${Math.ceil(14 - cyc)} s)`);
		}
		this.breathOrb.scale.setScalar(sc);
		this.breathHalo.scale.setScalar(sc * 1.06);
		if (camera) {
			this.breathHalo.lookAt(camera.getWorldPosition(this._vA));
		}
	}
}
