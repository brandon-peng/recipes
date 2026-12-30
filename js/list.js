// Recipe list: loads every YAML file, then filters by name search, type and tags.
(function () {
  'use strict';
  var R = window.Recipes, el = R.el;
  var recipes = [];
  var state = { text: '', type: '', tags: [] };

  var $search = document.getElementById('search');
  var $tags = document.getElementById('tags');
  var $list = document.getElementById('list');
  var $status = document.getElementById('status');

  // Search matches recipe names only
  function haystack(r) {
    return String(r.title || r.id).toLowerCase();
  }

  function matches(r) {
    if (state.type && r.type !== state.type) return false;
    var tags = r.tags || [];
    for (var i = 0; i < state.tags.length; i++) if (tags.indexOf(state.tags[i]) === -1) return false;
    if (!state.text) return true;
    return state.text.split(/\s+/).every(function (w) { return r._hay.indexOf(w) !== -1; });
  }

  function renderTags() {
    var all = {};
    recipes.forEach(function (r) { (r.tags || []).forEach(function (t) { all[t] = true; }); });
    $tags.textContent = '';
    Object.keys(all).sort().forEach(function (t) {
      var on = state.tags.indexOf(t) !== -1;
      var b = el('button', { type: 'button', class: 'chip small' + (on ? ' active' : ''), 'aria-pressed': String(on), text: t });
      b.addEventListener('click', function () {
        var i = state.tags.indexOf(t);
        if (i === -1) state.tags.push(t); else state.tags.splice(i, 1);
        render();
      });
      $tags.appendChild(b);
    });
  }

  function render() {
    renderTags();
    $list.textContent = '';
    var shown = recipes.filter(matches);
    shown.forEach(function (r) {
      var meta = [r.type === 'drink' ? 'Drink' : 'Food', 'Serves ' + (r.servings || '?')];
      var li = el('li', { class: 'card' }, [
        el('a', { href: 'recipe.html?r=' + encodeURIComponent(r.id) }, [
          el('h2', { text: r.title || r.id }),
          el('p', { class: 'meta', text: meta.join(' · ') }),
          (r.tags && r.tags.length) ? el('p', { class: 'tags', text: r.tags.join(', ') }) : null
        ])
      ]);
      $list.appendChild(li);
    });
    $status.textContent = shown.length ? '' : (recipes.length ? 'No recipes match.' : 'No recipes yet. Tap + to add one.');
  }

  $search.addEventListener('input', function () { state.text = $search.value.trim().toLowerCase(); render(); });
  document.querySelectorAll('.type-filter .chip').forEach(function (b) {
    b.addEventListener('click', function () {
      state.type = b.getAttribute('data-type');
      document.querySelectorAll('.type-filter .chip').forEach(function (x) { x.classList.toggle('active', x === b); });
      render();
    });
  });

  R.listRecipeFiles()
    .then(function (files) {
      return Promise.all(files.map(function (f) {
        return R.loadRecipe(f.name).catch(function (e) { console.warn(f.name, e); return null; });
      }));
    })
    .then(function (list) {
      recipes = list.filter(Boolean).map(function (r) {
        r.tags = Array.isArray(r.tags) ? r.tags.map(String) : [];
        r._hay = haystack(r);
        return r;
      }).sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); });
      render();
    })
    .catch(function (e) { $status.textContent = e.message; });
})();
