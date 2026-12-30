// Recipe page: renders one recipe scaled to the servings the reader enters.
(function () {
  'use strict';
  var R = window.Recipes, S = window.Scale, el = R.el;
  var id = new URLSearchParams(location.search).get('r') || '';
  var $status = document.getElementById('status');
  var $servings = document.getElementById('servings');
  var recipe = null;

  function render() {
    var base = Number(recipe.servings) || 1;
    var wanted = Math.max(1, Math.round(Number($servings.value) || base));
    var scale = S.scaleFactor(wanted, base);
    document.getElementById('factor').textContent =
      scale === 1 ? 'Base recipe' : '× ' + S.formatQty(scale) + ' (base ' + base + ')';

    var $ing = document.getElementById('ingredients');
    $ing.textContent = '';
    (recipe.ingredients || []).forEach(function (ing) {
      var s = S.scaleIngredient(ing, scale, recipe.type);
      var amount = [s.qtyText, s.unitText].filter(Boolean).join(' ');
      $ing.appendChild(el('li', {}, [
        amount ? el('span', { class: 'qty', text: amount }) : null,
        amount ? ' ' : null,
        el('span', { class: 'name', text: ing.name || '' }),
        ing.note ? el('span', { class: 'note', text: ', ' + ing.note }) : null
      ]));
    });

    var $steps = document.getElementById('steps');
    $steps.textContent = '';
    (recipe.steps || []).forEach(function (step) {
      var s = S.scaleStep(step, scale);
      var extras = [];
      if (s.timeText) extras.push(el('span', { class: 'time', text: s.timeText }));
      if (s.timeText && s.note) extras.push(' ');
      if (s.note) extras.push(el('span', { class: 'doneness', text: s.note }));
      $steps.appendChild(el('li', {}, [
        el('p', { text: step.text || '' }),
        extras.length ? el('p', { class: 'step-meta' }, extras) : null
      ]));
    });
  }

  function bump(d) {
    $servings.value = Math.max(1, (Math.round(Number($servings.value)) || 1) + d);
    render();
  }

  if (!/^[a-z0-9-]+$/i.test(id)) {
    $status.textContent = 'No recipe picked. Go back to the list.';
    return;
  }

  R.loadRecipe(id + '.yaml')
    .catch(function () { return R.loadRecipe(id + '.yml'); })
    .then(function (r) {
      recipe = r;
      document.title = r.title || 'Recipe';
      document.getElementById('title').textContent = r.title || id;
      var meta = [r.type === 'drink' ? 'Drink' : 'Food'];
      if (r.tags && r.tags.length) meta.push(r.tags.join(', '));
      document.getElementById('meta').textContent = meta.join(' · ');
      var params = new URLSearchParams(location.search);
      $servings.value = params.get('s') || r.servings || 1;
      document.getElementById('edit').href = 'add.html?edit=' + encodeURIComponent(r.file);
      $status.hidden = true;
      document.getElementById('content').hidden = false;
      render();
    })
    .catch(function (e) { $status.textContent = e.message; });

  $servings.addEventListener('input', render);
  document.getElementById('minus').addEventListener('click', function () { bump(-1); });
  document.getElementById('plus').addEventListener('click', function () { bump(1); });
})();
