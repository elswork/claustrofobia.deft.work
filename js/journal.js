/**
 * journal.js — Cuaderno Privado de Autorregistro para Especialista (100 % localStorage local, 0 red).
 *
 * Recoge las variables clínicas recomendadas para documentar episodios de claustrofobia:
 *   - Escena / situación específica, modo (VR / AR / 3D), nivel de intensidad (1–5) y tiempo de exposición.
 *   - Intensidad de ansiedad percibida (escala SUDS 0–10).
 *   - Síntomas físicos, pensamientos automáticos, duración del malestar residual y acciones de alivio.
 *
 * Seguridad: Cero uso de innerHTML; construcción íntegra del DOM con createElement y textContent.
 */

const STORAGE_KEY = 'claustrofobia_deft_journal_v1';

export const SYMPTOM_OPTIONS = [
	'Falta de aire / sensación de ahogo',
	'Opresión en el pecho',
	'Taquicardia / palpitaciones',
	'Sudoración o sofoco',
	'Mareo o inestabilidad',
	'Impulso urgente de escapar',
	'Tensión muscular o temblor',
	'Escalofríos / aversión a los bichos'
];

export const RELIEF_OPTIONS = [
	'Pasar al modo Aire Libre / Calma',
	'Respiración guiada lenta (4-4-6)',
	'Bajar el nivel de intensidad',
	'Pausar el movimiento de muros',
	'Hablar con acompañante',
	'Retirar el visor unos minutos'
];

export class ClinicalJournal {
	constructor(onCountChange) {
		this.onCountChange = onCountChange;
		this.entries = this.load();
	}

	load() {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return [];
			const parsed = JSON.parse(raw);
			return Array.isArray(parsed) ? parsed : [];
		} catch {
			return [];
		}
	}

	save() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
		} catch { /* almacenamiento restringido */ }
		this.onCountChange?.(this.entries.length);
	}

	addEntry(record) {
		const clean = {
			id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
			isoDate: new Date().toISOString(),
			personName: String(record.personName || 'Ángeles').trim().slice(0, 80),
			sceneTitle: String(record.sceneTitle || '').slice(0, 80),
			mode: String(record.mode || '3D').slice(0, 16),
			intensityLevel: Math.max(1, Math.min(5, Number(record.intensityLevel) || 1)),
			exposureSeconds: Math.max(0, Math.round(Number(record.exposureSeconds) || 0)),
			anxietySuds: Math.max(0, Math.min(10, Math.round(Number(record.anxietySuds) || 0))),
			aftermathDuration: String(record.aftermathDuration || 'Menos de 1 min').slice(0, 60),
			symptoms: Array.isArray(record.symptoms) ? record.symptoms.map((s) => String(s).slice(0, 80)) : [],
			thoughts: String(record.thoughts || '').trim().slice(0, 500),
			reliefActions: Array.isArray(record.reliefActions) ? record.reliefActions.map((s) => String(s).slice(0, 80)) : [],
			notes: String(record.notes || '').trim().slice(0, 500)
		};
		this.entries.unshift(clean);
		this.save();
		return clean;
	}

	deleteEntry(id) {
		this.entries = this.entries.filter((e) => e.id !== id);
		this.save();
	}

	clearAll() {
		this.entries = [];
		this.save();
	}

	formatDuration(sec) {
		const m = Math.floor(sec / 60);
		const s = sec % 60;
		return m > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`;
	}

	buildSpecialistReportText() {
		const lines = [
			'====================================================================',
			'REGISTRO DE EXPLORACIÓN DE CLAUSTROFOBIA (claustrofobia.deft.work)',
			`Fecha de exportación: ${new Date().toLocaleString('es-ES')}`,
			'Nota: Registro observacional orientativo para compartir con un profesional',
			'de la salud. No constituye diagnóstico ni asesoramiento médico.',
			'====================================================================',
			''
		];
		if (!this.entries.length) {
			lines.push('No hay sesiones registradas todavía.');
			return lines.join('\n');
		}
		this.entries.forEach((e, idx) => {
			const dt = new Date(e.isoDate).toLocaleString('es-ES');
			lines.push(`${idx + 1}. [${dt}] Persona: ${e.personName}`);
			lines.push(`   - Situación / Escena: ${e.sceneTitle} (Modo: ${e.mode}, Nivel ${e.intensityLevel}/5)`);
			lines.push(`   - Tiempo en la escena: ${this.formatDuration(e.exposureSeconds)}`);
			lines.push(`   - Ansiedad percibida (0-10): ${e.anxietySuds}/10`);
			lines.push(`   - Duración del malestar posterior: ${e.aftermathDuration}`);
			lines.push(`   - Síntomas físicos: ${e.symptoms.length ? e.symptoms.join(', ') : 'Ninguno marcado'}`);
			lines.push(`   - Pensamientos aparecidos: ${e.thoughts || '—'}`);
			lines.push(`   - Qué ayudó a aliviarlo: ${e.reliefActions.length ? e.reliefActions.join(', ') : '—'}`);
			if (e.notes) lines.push(`   - Observaciones adicionales: ${e.notes}`);
			lines.push('');
		});
		return lines.join('\n');
	}

	/** Renderiza la lista de entradas en un contenedor usando exclusivamente nodos DOM seguros. */
	renderList(containerEl) {
		while (containerEl.firstChild) containerEl.removeChild(containerEl.firstChild);

		if (!this.entries.length) {
			const empty = document.createElement('p');
			empty.className = 'journal-empty';
			empty.textContent = 'Aún no hay registros guardados. Tras probar una escena puedes anotar aquí la intensidad de ansiedad (0–10), los síntomas físicos y qué ayudó a aliviarla para llevarlo al especialista.';
			containerEl.appendChild(empty);
			return;
		}

		for (const e of this.entries) {
			const card = document.createElement('article');
			card.className = 'journal-entry';

			const head = document.createElement('div');
			head.className = 'journal-entry-head';

			const title = document.createElement('strong');
			const dt = new Date(e.isoDate).toLocaleString('es-ES', {
				day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
			});
			title.textContent = `${e.sceneTitle} · Ansiedad ${e.anxietySuds}/10`;

			const meta = document.createElement('span');
			meta.className = 'journal-entry-meta';
			meta.textContent = `${dt} · ${e.personName} · ${e.mode} Nivel ${e.intensityLevel}/5 · ${this.formatDuration(e.exposureSeconds)}`;

			const delBtn = document.createElement('button');
			delBtn.type = 'button';
			delBtn.className = 'journal-del-btn';
			delBtn.textContent = 'Eliminar';
			delBtn.addEventListener('click', () => {
				this.deleteEntry(e.id);
				this.renderList(containerEl);
			});

			head.append(title, meta, delBtn);
			card.appendChild(head);

			const addDetail = (label, value) => {
				if (!value) return;
				const p = document.createElement('p');
				p.className = 'journal-detail';
				const b = document.createElement('span');
				b.className = 'journal-detail-key';
				b.textContent = `${label}: `;
				const v = document.createElement('span');
				v.textContent = value;
				p.append(b, v);
				card.appendChild(p);
			};

			addDetail('Síntomas físicos', e.symptoms.join(', '));
			addDetail('Pensamientos', e.thoughts);
			addDetail('Duración del malestar', e.aftermathDuration);
			addDetail('Alivio eficaz', e.reliefActions.join(', '));
			addDetail('Notas', e.notes);

			containerEl.appendChild(card);
		}
	}
}
