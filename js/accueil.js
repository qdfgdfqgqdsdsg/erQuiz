(function () {
  const vueCours = document.getElementById('vue-cours');
  const vueConfig = document.getElementById('vue-config');
  const listeCours = document.getElementById('liste-cours');
  const choixNombre = document.getElementById('choix-nombre');

  const PALIERS = [10, 20, 30, 50, 100];
  const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  let cours = []; // { fichier, titre, description, nb, erreur }

  async function init() {
    let fichiers;
    try {
      fichiers = await chargerIndex();
    } catch (e) {
      afficherErreur(listeCours, messageChargement(e));
      return;
    }

    // Chargement de tous les cours en parallèle pour compter les questions.
    cours = await Promise.all(fichiers.map(async fichier => {
      const date = dateDepuisFichier(fichier);
      try {
        const c = await chargerCours(fichier);
        return { fichier, date, titre: c.titre, description: c.description, nb: c.questions.length };
      } catch (e) {
        console.error(e);
        return { fichier, date, titre: titreDepuisFichier(fichier), description: '', nb: 0, erreur: e.message };
      }
    }));

    // Tri par date d'examen croissante (cours sans date à la fin).
    cours.sort((a, b) => (a.date ? a.date.getTime() : Infinity) - (b.date ? b.date.getTime() : Infinity)
      || a.titre.localeCompare(b.titre, 'fr'));

    afficherListe();
    window.addEventListener('hashchange', router);
    router();
  }

  function messageChargement(e) {
    if (location.protocol === 'file:') {
      return "Le site doit être servi par un serveur web (le navigateur bloque la lecture des fichiers JSON en ouvrant index.html directement). Voir le README.";
    }
    return e.message;
  }

  function afficherListe() {
    if (!cours.length) {
      listeCours.replaceChildren(el('p', { class: 'discret', text: 'Aucun cours dans BanqueQuestions/index.json.' }));
      return;
    }
    listeCours.replaceChildren(...cours.map(c => {
      const desactive = c.nb === 0;
      const info = c.erreur ? 'Erreur de fichier'
        : c.nb === 0 ? 'Pas encore de questions'
        : pluriel(c.nb, 'question');
      return el('a', {
        class: 'carte',
        href: desactive ? null : '#cours=' + encodeURIComponent(c.fichier),
        'aria-disabled': desactive ? 'true' : null,
        title: c.erreur || null,
      },
        el('span', { class: 'carte-texte' },
          el('span', { class: 'carte-titre', text: c.titre }),
          c.date ? el('span', { class: 'carte-date', text: 'Examen le ' + FORMAT_DATE.format(c.date) }) : null,
        ),
        el('span', { class: 'carte-info', text: info }),
      );
    }));
  }

  function router() {
    const m = location.hash.match(/^#cours=(.+)$/);
    const c = m && cours.find(x => x.fichier === decodeURIComponent(m[1]));
    if (c && c.nb > 0) afficherConfig(c);
    else {
      vueConfig.hidden = true;
      vueCours.hidden = false;
    }
  }

  function afficherConfig(c) {
    document.getElementById('config-titre').textContent = c.titre;
    const desc = document.getElementById('config-desc');
    desc.textContent = c.description;
    desc.hidden = !c.description;
    document.getElementById('config-total').textContent =
      `${pluriel(c.nb, 'question')} dans la banque.`;

    // On ne propose que les paliers strictement inférieurs au total, puis "Toutes".
    const nombres = PALIERS.filter(n => n < c.nb);
    const boutons = nombres.map(n => lienQuiz(c, n, `${n} questions`, false));
    boutons.push(lienQuiz(c, c.nb, `Toutes (${c.nb})`, true));
    choixNombre.replaceChildren(...boutons);

    vueCours.hidden = true;
    vueConfig.hidden = false;
    window.scrollTo(0, 0);
  }

  function lienQuiz(c, n, libelle, principal) {
    const params = new URLSearchParams({ cours: c.fichier, n });
    return el('a', {
      class: 'bouton' + (principal ? ' bouton-principal' : ''),
      href: 'quiz.html?' + params,
      text: libelle,
    });
  }

  /** Grise les examens déjà passés dans le tableau du calendrier. */
  function marquerExamensPasses() {
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);
    document.querySelectorAll('#examens tr[data-date]').forEach(tr => {
      const fin = new Date(tr.dataset.date + 'T00:00:00');
      if (fin < aujourdhui) tr.classList.add('passe');
    });
  }

  marquerExamensPasses();
  init();
})();
