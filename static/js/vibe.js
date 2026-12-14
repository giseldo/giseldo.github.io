/* Tema claro/escuro e gaveta de navegação no celular. Sem dependências. */
(function () {
  var root = document.documentElement;

  /* ---------- Tema ---------- */
  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncThemeButtons() {
    var dark = currentTheme() === 'dark';
    var label = dark ? 'Usar tema claro' : 'Usar tema escuro';
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      var text = buttons[i].querySelector('[data-theme-label]');
      if (text) text.textContent = label;
      else buttons[i].setAttribute('aria-label', label);
    }
  }

  function setTheme(theme, remember) {
    root.setAttribute('data-theme', theme);
    if (remember) {
      try { localStorage.setItem('tema', theme); } catch (e) { /* armazenamento bloqueado: o tema vale só nesta visita */ }
    }
    syncThemeButtons();
  }

  document.addEventListener('click', function (event) {
    var toggle = event.target.closest('[data-theme-toggle]');
    if (toggle) setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
  });

  // Acompanha o sistema enquanto a pessoa não escolheu um tema.
  if (window.matchMedia) {
    var query = window.matchMedia('(prefers-color-scheme: dark)');
    var onSystemChange = function (event) {
      var saved = null;
      try { saved = localStorage.getItem('tema'); } catch (e) { /* ignora */ }
      if (!saved) setTheme(event.matches ? 'dark' : 'light', false);
    };
    if (query.addEventListener) query.addEventListener('change', onSystemChange);
    else if (query.addListener) query.addListener(onSystemChange);
  }

  syncThemeButtons();

  /* ---------- Gaveta de navegação (celular) ---------- */
  var openButton = document.querySelector('[data-nav-open]');
  var closeButton = document.querySelector('.sidebar-close');
  var appMain = document.querySelector('.app-main');
  var lastFocus = null;

  function setNav(open) {
    root.classList.toggle('nav-open', open);
    if (openButton) {
      openButton.setAttribute('aria-expanded', open ? 'true' : 'false');
      openButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    }
    if (appMain) {
      if (open) appMain.setAttribute('inert', '');
      else appMain.removeAttribute('inert');
    }
    if (open) {
      lastFocus = document.activeElement;
      if (closeButton) closeButton.focus();
    } else if (lastFocus && lastFocus.focus) {
      lastFocus.focus();
      lastFocus = null;
    }
  }

  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-nav-open]')) {
      setNav(!root.classList.contains('nav-open'));
    } else if (root.classList.contains('nav-open') &&
               (event.target.closest('[data-nav-close]') || event.target.closest('.sidebar a'))) {
      setNav(false);
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && root.classList.contains('nav-open')) setNav(false);
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth >= 768 && root.classList.contains('nav-open')) setNav(false);
    syncSidebarInert();
  });

  /* ---------- Painel esquerdo colapsável (desktop) ---------- */
  var sidebar = document.querySelector('.sidebar');
  var collapseButton = document.querySelector('.sidebar-collapse');
  var expandButton = document.querySelector('.sidebar-expand');

  function isDesktop() {
    return window.innerWidth >= 768;
  }

  function syncSidebarInert() {
    if (!sidebar) return;
    var shouldInert = isDesktop() && root.classList.contains('sidebar-collapsed');
    if (shouldInert) sidebar.setAttribute('inert', '');
    else sidebar.removeAttribute('inert');
  }

  function setSidebarCollapsed(collapsed, remember) {
    root.classList.toggle('sidebar-collapsed', collapsed);
    var toggles = document.querySelectorAll('[data-sidebar-toggle]');
    for (var i = 0; i < toggles.length; i++) {
      toggles[i].setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
    syncSidebarInert();
    if (remember) {
      try { localStorage.setItem('painel-recolhido', collapsed ? '1' : '0'); } catch (e) { /* ignora */ }
    }
  }

  document.addEventListener('click', function (event) {
    var toggle = event.target.closest('[data-sidebar-toggle]');
    if (!toggle) return;
    var nextCollapsed = !root.classList.contains('sidebar-collapsed');
    setSidebarCollapsed(nextCollapsed, true);
    if (nextCollapsed && expandButton && expandButton.focus) expandButton.focus();
    else if (!nextCollapsed && collapseButton && collapseButton.focus) collapseButton.focus();
  });

  setSidebarCollapsed(root.classList.contains('sidebar-collapsed'), false);

  /* ---------- Tópicos da página (scrollspy) ---------- */
  var tocNav = document.getElementById('TableOfContents');
  if (tocNav) {
    var tocLinks = tocNav.querySelectorAll('a[href^="#"]');
    var targets = [];
    for (var j = 0; j < tocLinks.length; j++) {
      var hash = tocLinks[j].getAttribute('href').slice(1);
      var target = hash ? document.getElementById(decodeURIComponent(hash)) : null;
      if (target) {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        targets.push({ link: tocLinks[j], el: target });
      }
    }

    if (targets.length) {
      if (window.CSS && CSS.supports && CSS.supports('scroll-target-group: auto')) {
        var syncAriaCurrent = function () {
          var current = tocNav.querySelector('a:target-current');
          for (var k = 0; k < tocLinks.length; k++) {
            tocLinks[k].setAttribute('aria-current', tocLinks[k] === current ? 'true' : 'false');
          }
        };
        syncAriaCurrent();
        document.addEventListener('scrollend', syncAriaCurrent);
        window.addEventListener('hashchange', syncAriaCurrent);
      } else if ('IntersectionObserver' in window) {
        var setActiveLink = function (activeLink) {
          for (var k = 0; k < tocLinks.length; k++) {
            var isActive = tocLinks[k] === activeLink;
            tocLinks[k].classList.toggle('target-current', isActive);
            tocLinks[k].setAttribute('aria-current', isActive ? 'true' : 'false');
          }
        };
        var observer = new IntersectionObserver(function (entries) {
          for (var k = 0; k < entries.length; k++) {
            if (entries[k].isIntersecting) {
              for (var m = 0; m < targets.length; m++) {
                if (targets[m].el === entries[k].target) {
                  setActiveLink(targets[m].link);
                  break;
                }
              }
            }
          }
        }, { rootMargin: '-15% 0px -70% 0px', threshold: 0 });
        for (var k = 0; k < targets.length; k++) observer.observe(targets[k].el);
      }
    }
  }
})();
