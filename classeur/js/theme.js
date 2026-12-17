/* Thème mémorisé, appliqué avant le premier rendu pour éviter un flash. Script classique, volontairement minuscule. */
try {
  var t = localStorage.getItem("classeur:theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch (e) { /* stockage indisponible : le thème suit le système */ }
