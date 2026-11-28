// Fonctions partagées entre l'accueil et le quiz.
const DOSSIER = 'BanqueQuestions/';

async function chargerJson(chemin) {
  const rep = await fetch(chemin, { cache: 'no-cache' });
  if (!rep.ok) throw new Error(`Impossible de charger ${chemin} (${rep.status})`);
  const texte = (await rep.text()).replace(/^﻿/, '');
  if (!texte.trim()) return null; // fichier vide (cours pas encore rempli)
  try {
    return JSON.parse(texte);
  } catch (e) {
    throw new Error(`JSON invalide dans ${chemin} : ${e.message}`);
  }
}

/** Liste des fichiers de cours déclarés dans BanqueQuestions/index.json */
async function chargerIndex() {
  const data = (await chargerJson(DOSSIER + 'index.json')) || [];
  const liste = Array.isArray(data) ? data : data.cours;
  if (!Array.isArray(liste)) throw new Error('index.json doit contenir une liste de fichiers.');
  return liste.map(f => (typeof f === 'string' ? f : f.fichier)).filter(Boolean);
}

/** Charge un cours et renvoie { fichier, titre, description, questions: [...] } normalisé. */
async function chargerCours(fichier) {
  const data = (await chargerJson(DOSSIER + encodeURIComponent(fichier))) || {};
  const brutes = Array.isArray(data) ? data : (data.questions || []);
  const questions = [];
  brutes.forEach((q, i) => {
    const n = normaliserQuestion(q);
    if (n) questions.push(n);
    else console.warn(`[${fichier}] question n°${i + 1} ignorée (format invalide)`, q);
  });
  return {
    fichier,
    titre: (!Array.isArray(data) && data.titre) || titreDepuisFichier(fichier),
    description: (!Array.isArray(data) && data.description) || '',
    questions,
  };
}

/** "GRH_formation_1412.json" -> "GRH formation" */
function titreDepuisFichier(fichier) {
  return fichier.replace(/\.json$/i, '').replace(/_\d{4}$/, '').replace(/[_-]+/g, ' ').trim();
}

/**
 * Date d'examen lue à la fin du nom de fichier : "_JJMM.json" (ex. tdo_0712.json = 7 décembre).
 * L'année est déduite de l'année universitaire en cours (sept. -> août). Renvoie null si absente.
 */
function dateDepuisFichier(fichier) {
  const m = fichier.match(/_(\d{2})(\d{2})\.json$/i);
  if (!m) return null;
  const jour = +m[1], mois = +m[2];
  if (mois < 1 || mois > 12 || jour < 1 || jour > 31) return null;
  const maintenant = new Date();
  const debutAnnee = maintenant.getMonth() >= 7 ? maintenant.getFullYear() : maintenant.getFullYear() - 1;
  return new Date(mois >= 8 ? debutAnnee : debutAnnee + 1, mois - 1, jour);
}

/**
 * Format attendu :
 *   { "question": "...", "choix": ["A", "B", "C"], "reponse": 1, "explication": "..." }
 * "reponse" peut être : un index (0 = premier choix), le texte exact d'un choix,
 * ou une liste de l'un ou l'autre (plusieurs bonnes réponses).
 */
function normaliserQuestion(q) {
  if (!q || typeof q.question !== 'string' || !Array.isArray(q.choix) || q.choix.length < 2) return null;
  const choix = q.choix.map(String);
  const reps = Array.isArray(q.reponse) ? q.reponse : [q.reponse];
  const bonnes = [];
  for (const r of reps) {
    let idx = -1;
    if (typeof r === 'number') idx = r;
    else if (typeof r === 'string') idx = choix.findIndex(c => c.trim() === r.trim());
    if (idx < 0 || idx >= choix.length) return null;
    if (!bonnes.includes(idx)) bonnes.push(idx);
  }
  if (!bonnes.length) return null;
  return {
    question: q.question,
    choix,
    bonnes,
    explication: typeof q.explication === 'string' ? q.explication : '',
  };
}

/** Mélange de Fisher-Yates (renvoie une copie). */
function melanger(tableau) {
  const t = tableau.slice();
  for (let i = t.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [t[i], t[j]] = [t[j], t[i]];
  }
  return t;
}

/** Petit utilitaire de création d'éléments (le texte passe toujours par textContent). */
function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of enfants) if (c) e.append(c);
  return e;
}

function afficherErreur(conteneur, message) {
  conteneur.replaceChildren(el('div', { class: 'message-erreur', text: message }));
}

function pluriel(n, mot) {
  return `${n} ${mot}${n > 1 ? 's' : ''}`;
}
