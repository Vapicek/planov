/* Pláňov, web: výběr jazyka, menu na telefonu a starosta, který jde s tebou po cestě */
(function () {
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-j]');
    if (a) { try { localStorage.setItem('planov-jazyk', a.getAttribute('data-j')); } catch (x) {} }
    var d = document.querySelector('.jazyky[open]');
    if (d && !d.contains(e.target)) d.removeAttribute('open');
  });
  var m = document.querySelector('.menu'), b = m && m.querySelector('button');
  if (b) {
    m.classList.add('js');
    var zavri = function () { m.classList.remove('otevrene'); b.setAttribute('aria-expanded', 'false'); };
    b.addEventListener('click', function () {
      b.setAttribute('aria-expanded', m.classList.toggle('otevrene') ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) { if (!m.contains(e.target)) zavri(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (m.classList.contains('otevrene')) { zavri(); b.focus(); }
      var d = document.querySelector('.jazyky[open]'); if (d) { d.removeAttribute('open'); d.querySelector('summary').focus(); }
    });
  }

  // Starosta Bohouš jde po cestě tam, kam se zrovna díváš.
  var s = document.querySelector('.pruvodce'), mapa = document.querySelector('.mapa');
  if (!s || !mapa || !window.matchMedia) return;
  var velka = matchMedia('(min-width:1180px)'), klid = matchMedia('(prefers-reduced-motion:reduce)');
  var C = [[1104, 640], [1040, 672], [336, 1024], [1232, 1472], [272, 1952], [1232, 2432], [272, 2912], [700, 3126]];
  var D = [0], i;
  for (i = 1; i < C.length; i++) D[i] = D[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]);
  var kde = 0, kam = 0, cas = 0, bezi = false, obr = s.querySelector('img');
  function vyska(y) {            // jak daleko po cestě je místo ve výšce y
    if (y <= C[0][1]) return 0;
    for (var k = 1; k < C.length; k++) if (y <= C[k][1]) return D[k - 1] + (D[k] - D[k - 1]) * (y - C[k - 1][1]) / (C[k][1] - C[k - 1][1]);
    return D[D.length - 1];
  }
  function postav(smer) {
    for (var k = 1; k < C.length - 1 && D[k] < kde; k++) ;
    var t = (kde - D[k - 1]) / (D[k] - D[k - 1]), dx = C[k][0] - C[k - 1][0];
    var x = C[k - 1][0] + dx * t, y = C[k - 1][1] + (C[k][1] - C[k - 1][1]) * t;
    s.style.transform = 'translate(' + (x - 23).toFixed(1) + 'px,' + (y - 66).toFixed(1) + 'px)' + (dx * smer < 0 ? ' scaleX(-1)' : '');
  }
  function cil() { var r = mapa.getBoundingClientRect(); return vyska((innerHeight * 0.55 - r.top) / r.height * 3200); }
  function krok(t) {
    var dt = Math.min(0.05, (t - cas) / 1000 || 0.016), d = kam - kde; cas = t;
    if (Math.abs(d) < 2) { bezi = false; s.classList.remove('jde'); return; }
    if (Math.abs(d) > 1500) kde = kam - (d > 0 ? 700 : -700);          // velký skok: objeví se poblíž
    var v = Math.max(120, Math.min(620, Math.abs(kam - kde) * 1.6)) * dt;
    kde += (kam > kde ? 1 : -1) * Math.min(v, Math.abs(kam - kde));
    postav(d > 0 ? 1 : -1); requestAnimationFrame(krok);
  }
  function posun() {
    if (!velka.matches) return;
    kam = cil();
    if (klid.matches) { kde = kam; postav(1); return; }
    if (!bezi && Math.abs(kam - kde) > 6) { bezi = true; cas = performance.now(); s.classList.add('jde'); requestAnimationFrame(krok); }
  }
  kde = kam = velka.matches ? cil() : 0; postav(1);
  addEventListener('scroll', posun, { passive: true }); addEventListener('resize', posun);
})();
