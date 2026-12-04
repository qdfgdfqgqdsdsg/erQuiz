(function () {
  const zone = document.getElementById('zone-quiz');
  const params = new URLSearchParams(location.search);
  const fichier = params.get('cours');
  const nbDemande = parseInt(params.get('n'), 10) || 10;
  const modeErreurs = params.get('mode') === 'erreurs';
  const CLE_ERREURS = 'erquiz-erreurs';
  const LETTRES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  let titreCours = '';
  let serie = [];        // questions de la série en cours (choix déjà mélangés)
  let index = 0;
  let score = 0;
  let historique = [];   // { q, choisis: [indices], juste }
  let etat = null;       // { selection: Set, repondu: bool }

  async function init() {
    if (!fichier) {
      afficherErreur(zone, 'Aucun cours indiqué.');
      return;
    }
    let cours;
    try {
      cours = await chargerCours(fichier);
    } catch (e) {
      afficherErreur(zone, e.message);
      return;
    }
    titreCours = cours.titre;
    document.getElementById('cours-nom').textContent = titreCours;
    document.title = `${titreCours} – ErQuiz`;

    let source = cours.questions;
    if (modeErreurs) {
      try {
        source = JSON.parse(sessionStorage.getItem(CLE_ERREURS)) || [];
      } catch { source = []; }
      if (!source.length) {
        afficherErreur(zone, 'Aucune erreur à retravailler.');
        return;
      }
    }
    if (!source.length) {
      afficherErreur(zone, 'Ce cours ne contient aucune question valide.');
      return;
    }

    const nb = modeErreurs ? source.length : Math.min(nbDemande, source.length);
    serie = melanger(source).slice(0, nb).map(preparerQuestion);
    document.addEventListener('keydown', clavier);
    afficherQuestion();
  }

  /** Mélange les choix tout en conservant la question d'origine (pour "refaire les erreurs"). */
  function preparerQuestion(q) {
    const ordre = melanger(q.choix.map((_, i) => i));
    return {
      origine: q,
      question: q.question,
      explication: q.explication,
      choix: ordre.map(i => q.choix[i]),
      bonnes: ordre.map((i, pos) => (q.bonnes.includes(i) ? pos : -1)).filter(p => p >= 0),
    };
  }

  /**
   * Points d'une question (entre 0 et 1), avec n = nombre de bonnes réponses :
   * chaque bonne case cochée +1/n, chaque mauvaise case cochée -(1/n)/2, plancher à 0.
   */
  function calculerPoints(q, choisis) {
    const n = q.bonnes.length;
    const justes = choisis.filter(i => q.bonnes.includes(i)).length;
    const fausses = choisis.length - justes;
    return Math.max(0, (justes - fausses / 2) / n);
  }

  /** 1 -> "1", 0.6666 -> "0,67" */
  function formaterPoints(p) {
    return p.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  }

  function afficherQuestion() {
    const q = serie[index];
    const multiple = q.bonnes.length > 1;
    etat = { selection: new Set(), repondu: false };

    const boutonsChoix = q.choix.map((texte, i) =>
      el('button', {
        class: 'choix',
        type: 'button',
        'data-i': i,
        onclick: () => cliquerChoix(i),
      },
        el('span', { class: 'choix-lettre', text: LETTRES[i] || i + 1 }),
        el('span', { text: texte }),
      ));

    const pied = el('div', { class: 'actions', id: 'actions' });
    if (multiple) {
      pied.append(el('button', {
        class: 'bouton bouton-principal', type: 'button', id: 'valider',
        disabled: true, text: 'Valider', onclick: valider,
      }));
    }

    zone.replaceChildren(...[
      el('div', { class: 'progression' },
        el('span', { text: `Question ${index + 1} / ${serie.length}` }),
        el('span', { text: `Score : ${formaterPoints(score)}` }),
      ),
      el('div', { class: 'barre' }, el('span', { style: `width:${(index / serie.length) * 100}%` })),
      el('p', { class: 'question', text: q.question }),
      multiple ? el('p', { class: 'discret consigne', text: `Plusieurs réponses attendues (${q.bonnes.length}).` }) : null,
      el('div', { class: 'choix-liste' }, ...boutonsChoix),
      el('div', { id: 'retour' }),
      pied,
    ].filter(Boolean));
    window.scrollTo(0, 0);
  }

  function cliquerChoix(i) {
    if (etat.repondu) return;
    const q = serie[index];
    if (q.bonnes.length > 1) {
      if (etat.selection.has(i)) etat.selection.delete(i);
      else etat.selection.add(i);
      zone.querySelectorAll('.choix').forEach(b =>
        b.classList.toggle('selectionne', etat.selection.has(+b.dataset.i)));
      document.getElementById('valider').disabled = etat.selection.size === 0;
    } else {
      etat.selection = new Set([i]);
      valider();
    }
  }

  function valider() {
    if (etat.repondu || etat.selection.size === 0) return;
    etat.repondu = true;
    const q = serie[index];
    const choisis = [...etat.selection].sort((a, b) => a - b);
    const juste = choisis.length === q.bonnes.length && choisis.every(i => q.bonnes.includes(i));
    const points = calculerPoints(q, choisis);
    score += points;
    historique.push({ q, choisis, juste, points });
    const titreRetour = (juste ? 'Bonne réponse' : points > 0 ? 'Réponse partielle' : 'Mauvaise réponse')
      + (q.bonnes.length > 1 ? ` · ${formaterPoints(points)} / 1 point` : '');
    // Le score en haut d'écran est mis à jour dès la validation.
    zone.querySelector('.progression span:last-child').textContent = `Score : ${formaterPoints(score)}`;

    zone.querySelectorAll('.choix').forEach(b => {
      const i = +b.dataset.i;
      b.disabled = true;
      b.classList.remove('selectionne');
      if (q.bonnes.includes(i)) b.classList.add('bon');
      else if (etat.selection.has(i)) b.classList.add('faux');
      else b.classList.add('estompe');
    });

    const retour = document.getElementById('retour');
    retour.replaceChildren(el('div', { class: 'retour-reponse ' + (juste ? 'ok' : points > 0 ? 'partiel' : 'ko') },
      el('p', { class: 'retour-titre', text: titreRetour }),
      q.explication ? el('p', { class: 'explication', text: q.explication }) : null,
    ));

    const derniere = index === serie.length - 1;
    const suivant = el('button', {
      class: 'bouton bouton-principal', type: 'button', id: 'suivant',
      text: derniere ? 'Voir les résultats' : 'Question suivante',
      onclick: suivante,
    });
    document.getElementById('actions').replaceChildren(suivant);
    suivant.focus({ preventScroll: true });
    retour.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function suivante() {
    index++;
    if (index < serie.length) afficherQuestion();
    else afficherResultats();
  }

  function afficherResultats() {
    etat = null;
    const total = serie.length;
    const pct = Math.round((score / total) * 100);
    const erreurs = historique.filter(h => !h.juste);

    // Sauvegarde des erreurs pour pouvoir les refaire.
    try {
      sessionStorage.setItem(CLE_ERREURS, JSON.stringify(erreurs.map(h => h.q.origine)));
    } catch { /* stockage indisponible : le bouton ne sera simplement pas proposé */ }

    const urlErreurs = 'quiz.html?' + new URLSearchParams({ cours: fichier, mode: 'erreurs' });
    const urlNouveau = 'quiz.html?' + new URLSearchParams({ cours: fichier, n: nbDemande });

    const blocs = [
      el('div', { class: 'score' },
        el('div', { class: 'score-valeur', text: `${formaterPoints(score)} / ${total}` }),
        el('div', { class: 'score-pourcent', text: `${pct} % de réussite` }),
      ),
      el('div', { class: 'actions' },
        erreurs.length ? el('a', { class: 'bouton bouton-principal', href: urlErreurs, text: `Refaire les erreurs (${erreurs.length})` }) : null,
        modeErreurs ? null : el('a', { class: 'bouton', href: urlNouveau, text: 'Nouvelle série' }),
        el('a', { class: 'bouton', href: 'index.html', text: 'Accueil' }),
      ),
    ];

    if (erreurs.length) {
      blocs.push(el('h3', { class: 'titre-section', text: 'À revoir' }));
      blocs.push(el('div', { class: 'liste' }, ...erreurs.map(({ q, choisis, points }) =>
        el('div', { class: 'erreur' },
          el('p', { class: 'question', text: q.question }),
          q.bonnes.length > 1 ? el('p', { class: 'discret', text: `Points : ${formaterPoints(points)} / 1` }) : null,
          el('p', { class: 'ta-reponse', text: 'Ta réponse : ' + choisis.map(i => q.choix[i]).join(' · ') }),
          el('p', { class: 'bonne-reponse', text: 'Bonne réponse : ' + q.bonnes.map(i => q.choix[i]).join(' · ') }),
          q.explication ? el('p', { class: 'discret explication', text: q.explication }) : null,
        ))));
    }

    zone.replaceChildren(...blocs);
    window.scrollTo(0, 0);
  }

  /** Raccourcis PC : 1-9 ou A-Z pour choisir, Entrée pour valider / continuer. */
  function clavier(ev) {
    if (!etat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const q = serie[index];
    if (ev.key === 'Enter') {
      if (etat.repondu) { ev.preventDefault(); suivante(); }
      else if (q.bonnes.length > 1 && etat.selection.size) { ev.preventDefault(); valider(); }
      return;
    }
    let i = -1;
    if (/^[1-9]$/.test(ev.key)) i = +ev.key - 1;
    else if (/^[a-z]$/i.test(ev.key)) i = LETTRES.indexOf(ev.key.toUpperCase());
    if (i >= 0 && i < q.choix.length) { ev.preventDefault(); cliquerChoix(i); }
  }

  init();
})();
