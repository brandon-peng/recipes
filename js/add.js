// Add or edit a recipe in four screens (name, ingredients, steps, review), then commit
// the YAML file to the repo through the GitHub contents API.
// New recipe: add.html   Edit: add.html?edit=beef-stew.yaml
(function () {
  'use strict';
  var R = window.Recipes, S = window.Scale, el = R.el;
  var $ = function (id) { return document.getElementById(id); };

  var UNITS = ['tsp', 'tbsp', 'cup', 'oz', 'fl oz', 'lb', 'g', 'kg', 'ml', 'l', 'whole', 'clove', 'can', 'pinch', 'dash'];
  var OTHER = '__other';
  var COMMON_TAGS = ['breakfast', 'lunch', 'dinner', 'appetizer', 'soup'];
  var LAST = 3;
  var current = 0;
  var editing = null; // {file, sha} when editing an existing recipe

  // ---------- token ----------
  function showTokenState() {
    var has = Boolean(R.getToken());
    $('token-state').textContent = has ? 'saved' : 'not set';
    $('token-state').className = 'badge' + (has ? ' ok' : '');
    if (!has) $('token-box').open = true;
  }
  $('save-token').addEventListener('click', function () {
    var t = $('token').value.trim();
    if (!t) { $('token-msg').textContent = 'Paste a token first.'; return; }
    R.setToken(t);
    $('token').value = '';
    $('token-msg').textContent = 'Saved in this browser.';
    showTokenState();
  });
  $('forget-token').addEventListener('click', function () {
    R.clearToken();
    $('token-msg').textContent = 'Token removed from this browser.';
    showTokenState();
  });
  $('check-token').addEventListener('click', function () {
    if (!R.getToken()) { $('token-msg').textContent = 'No token saved.'; return; }
    $('token-msg').textContent = 'Checking…';
    R.api(R.repoPath()).then(function (res) {
      if (res.status === 401) throw new Error('GitHub rejected the token. It may have expired.');
      if (res.status === 404) throw new Error('This token can’t see ' + R.cfg.owner + '/' + R.cfg.repo + '.');
      if (!res.ok) throw new Error('GitHub returned ' + res.status + '.');
      return res.json();
    }).then(function (repo) {
      var canWrite = repo.permissions && repo.permissions.push;
      $('token-msg').textContent = canWrite
        ? 'Token works and can write to ' + repo.full_name + '.'
        : 'Token can read ' + repo.full_name + ' but may not be able to write. Check Contents: Read and write.';
    }).catch(function (e) { $('token-msg').textContent = e.message; });
  });

  // ---------- tags ----------
  function readTags() {
    var tags = $('tags').value.split(',').map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean);
    return tags.filter(function (t, i) { return tags.indexOf(t) === i; });
  }

  // Buttons that add or remove a common tag in the text box
  function renderTagPicks() {
    var tags = readTags();
    $('tag-picks').querySelectorAll('button').forEach(function (b) {
      var on = tags.indexOf(b.textContent) !== -1;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  COMMON_TAGS.forEach(function (t) {
    var b = el('button', { type: 'button', class: 'chip small', 'aria-pressed': 'false', text: t });
    b.addEventListener('click', function () {
      var tags = readTags(), i = tags.indexOf(t);
      if (i === -1) tags.push(t); else tags.splice(i, 1);
      $('tags').value = tags.join(', ');
      renderTagPicks();
    });
    $('tag-picks').appendChild(b);
  });
  $('tags').addEventListener('input', renderTagPicks);

  // ---------- rows ----------
  function removeButton(row) {
    var b = el('button', { type: 'button', class: 'icon secondary', 'aria-label': 'Remove row', text: '×' });
    b.addEventListener('click', function () { row.remove(); });
    return b;
  }

  function unitPicker(value) {
    var select = el('select', { class: 'i-unit', 'aria-label': 'Unit' });
    select.appendChild(el('option', { value: '', text: '(none)' }));
    UNITS.forEach(function (u) { select.appendChild(el('option', { value: u, text: u })); });
    select.appendChild(el('option', { value: OTHER, text: 'Other…' }));
    var other = el('input', { class: 'i-unit-other', placeholder: 'Unit', 'aria-label': 'Other unit', maxlength: '20' });
    var v = (value || '').trim();
    if (!v) select.value = '';
    else if (UNITS.indexOf(v) !== -1) select.value = v;
    else { select.value = OTHER; other.value = v; }
    select.addEventListener('change', function () {
      other.hidden = select.value !== OTHER;
      if (!other.hidden && !other.value) other.focus();
    });
    other.hidden = select.value !== OTHER;
    return el('div', { class: 'unit-wrap' }, [select, other]);
  }

  function addIngredient(v) {
    v = v || {};
    var row = el('div', { class: 'ing-row' });
    var qty = v.qty == null ? '' : (typeof v.qty === 'number' ? S.formatQty(v.qty) : String(v.qty));
    row.appendChild(el('input', { class: 'i-qty', placeholder: 'Qty', 'aria-label': 'Quantity', inputmode: 'decimal', value: qty }));
    row.appendChild(unitPicker(v.unit));
    row.appendChild(el('input', { class: 'i-name', placeholder: 'Ingredient', 'aria-label': 'Ingredient name', value: v.name || '' }));
    row.appendChild(el('input', { class: 'i-note', placeholder: 'Note (optional)', 'aria-label': 'Note', value: v.note || '' }));
    row.appendChild(removeButton(row));
    $('ingredients').appendChild(row);
    return row;
  }

  function addStep(v) {
    v = v || {};
    var row = el('div', { class: 'step-row' });
    var text = el('textarea', { class: 's-text', rows: '2', placeholder: 'What to do', 'aria-label': 'Step text' });
    text.value = v.text || '';
    var scale = el('select', { class: 's-scale', 'aria-label': 'How the time scales' }, [
      el('option', { value: 'fixed', text: 'fixed: same time' }),
      el('option', { value: 'size', text: 'size: longer when bigger' }),
      el('option', { value: 'batch', text: 'batch: more batches' })
    ]);
    scale.value = v.scale || 'fixed';
    var per = el('input', { class: 's-per', type: 'number', min: '0.25', step: '0.25', 'aria-label': 'Base recipes per batch', value: v.per_batch || '1' });
    var perWrap = el('label', { class: 's-per-wrap' }, ['Base recipes per batch ', per]);
    function togglePer() { perWrap.hidden = scale.value !== 'batch'; }
    scale.addEventListener('change', togglePer);
    togglePer();
    row.appendChild(text);
    row.appendChild(el('div', { class: 'step-opts' }, [
      el('input', { class: 's-time', type: 'number', min: '0', step: '1', placeholder: 'Minutes', 'aria-label': 'Time in minutes', inputmode: 'numeric', value: v.time || '' }),
      scale,
      perWrap,
      removeButton(row)
    ]));
    $('steps').appendChild(row);
    return row;
  }

  // ---------- read the form, one screen at a time ----------
  function readName() {
    var errors = [];
    var title = $('title').value.trim();
    if (!title) errors.push('Add a recipe name.');
    var servings = Math.round(Number($('servings').value));
    if (!(servings >= 1)) errors.push('Base servings must be 1 or more.');
    return { errors: errors, title: title, type: $('type').value, servings: servings, tags: readTags() };
  }

  function readIngredients() {
    var errors = [], list = [];
    document.querySelectorAll('.ing-row').forEach(function (row, i) {
      var name = row.querySelector('.i-name').value.trim();
      var qtyText = row.querySelector('.i-qty').value.trim();
      var sel = row.querySelector('.i-unit').value;
      var unit = sel === OTHER ? row.querySelector('.i-unit-other').value.trim() : sel;
      var note = row.querySelector('.i-note').value.trim();
      if (!name && !qtyText && !unit && !note) return; // empty row
      var n = 'Ingredient ' + (i + 1);
      if (!name) errors.push(n + ' needs a name.');
      if (sel === OTHER && !unit) errors.push(n + ': type the unit, or pick one from the list.');
      var ing = {};
      if (qtyText) {
        var q = S.parseQty(qtyText);
        if (isNaN(q) || q <= 0) errors.push(n + ': “' + qtyText + '” isn’t a quantity. Use 2, 1.5, 3/4 or 1 1/2.');
        else ing.qty = Math.round(q * 10000) / 10000;
      }
      if (unit) ing.unit = unit;
      ing.name = name;
      if (note) ing.note = note;
      list.push(ing);
    });
    if (!list.length && !errors.length) errors.push('Add at least one ingredient.');
    return { errors: errors, list: list };
  }

  function readSteps() {
    var errors = [], list = [];
    document.querySelectorAll('.step-row').forEach(function (row, i) {
      var text = row.querySelector('.s-text').value.trim();
      var time = row.querySelector('.s-time').value.trim();
      var scale = row.querySelector('.s-scale').value;
      if (!text && !time) return;
      if (!text) errors.push('Step ' + (i + 1) + ' needs text.');
      var step = { text: text };
      if (time) {
        var t = Number(time);
        if (!(t > 0)) errors.push('Step ' + (i + 1) + ': time must be minutes above 0.');
        else step.time = t;
        step.scale = scale;
        if (scale === 'batch') {
          var per = Number(row.querySelector('.s-per').value);
          step.per_batch = per > 0 ? per : 1;
        }
      }
      list.push(step);
    });
    if (!list.length && !errors.length) errors.push('Add at least one step.');
    return { errors: errors, list: list };
  }

  function collect() {
    var a = readName(), b = readIngredients(), c = readSteps();
    var recipe = { title: a.title, type: a.type };
    if (a.tags.length) recipe.tags = a.tags;
    recipe.servings = a.servings;
    recipe.ingredients = b.list;
    recipe.steps = c.list;
    return { recipe: recipe, errors: a.errors.concat(b.errors, c.errors) };
  }

  // Same layout as the format doc: tags inline, one ingredient or step per line.
  function toYaml(recipe) {
    var head = { title: recipe.title, type: recipe.type };
    if (recipe.tags) head.tags = recipe.tags;
    head.servings = recipe.servings;
    var opts = { lineWidth: -1, noRefs: true };
    return window.jsyaml.dump(head, Object.assign({ flowLevel: 1 }, opts)) +
      window.jsyaml.dump({ ingredients: recipe.ingredients, steps: recipe.steps }, Object.assign({ flowLevel: 2 }, opts));
  }

  // ---------- review ----------
  function renderReview() {
    var r = collect().recipe;
    var box = $('review');
    box.textContent = '';
    box.appendChild(el('h2', { text: r.title }));
    var meta = [R.typeLabel(r.type), 'Serves ' + r.servings];
    if (r.tags) meta.push(r.tags.join(', '));
    box.appendChild(el('p', { class: 'meta', text: meta.join(' · ') }));
    box.appendChild(el('h3', { text: 'Ingredients' }));
    box.appendChild(el('ul', { class: 'ingredients' }, r.ingredients.map(function (i) {
      var amount = [i.qty == null ? '' : S.formatQty(i.qty), i.unit || ''].filter(Boolean).join(' ');
      return el('li', {}, [
        amount ? el('span', { class: 'qty', text: amount }) : null,
        amount ? ' ' : null,
        i.name,
        i.note ? el('span', { class: 'note', text: ', ' + i.note }) : null
      ]);
    })));
    box.appendChild(el('h3', { text: 'Steps' }));
    box.appendChild(el('ol', { class: 'steps' }, r.steps.map(function (s) {
      var info = s.time
        ? S.formatMinutes(s.time) + ', ' + s.scale + (s.scale === 'batch' ? ' (' + s.per_batch + ' per batch)' : '')
        : '';
      return el('li', {}, [
        el('p', { text: s.text }),
        info ? el('p', { class: 'step-meta' }, [el('span', { class: 'time', text: info })]) : null
      ]);
    })));
    $('preview').textContent = toYaml(r);
  }

  // ---------- screens ----------
  var readers = [readName, readIngredients, readSteps];

  function show(i) {
    current = i;
    document.querySelectorAll('.screen').forEach(function (s) {
      s.hidden = Number(s.getAttribute('data-screen')) !== i;
    });
    document.querySelectorAll('.progress li').forEach(function (li) {
      var n = Number(li.getAttribute('data-step'));
      li.className = n === i ? 'active' : (n < i ? 'done' : '');
    });
    $('back').hidden = i === 0;
    $('next').hidden = i === LAST;
    $('save').hidden = i !== LAST;
    $('form-msg').textContent = '';
    if (i === LAST) { renderReview(); showTokenState(); }
    var first = document.querySelector('.screen[data-screen="' + i + '"] input, .screen[data-screen="' + i + '"] textarea');
    if (first && i < LAST) first.focus();
    window.scrollTo(0, 0);
  }

  $('next').addEventListener('click', function () {
    var res = readers[current]();
    if (res.errors.length) { $('form-msg').textContent = res.errors.join(' '); return; }
    show(current + 1);
  });
  $('back').addEventListener('click', function () { show(Math.max(0, current - 1)); });
  // Enter in a field moves to the next screen instead of saving
  $('form').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target.id === 'token') {
      ev.preventDefault();
      $('save-token').click();
      return;
    }
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && current < LAST) {
      ev.preventDefault();
      $('next').click();
    }
  });

  // ---------- save ----------
  var saving = false;
  $('form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (saving || current !== LAST) return;
    var msg = $('form-msg');
    var c = collect();
    if (c.errors.length) { msg.textContent = c.errors.join(' '); return; }
    if (!R.repoReady()) { msg.textContent = 'Set owner and repo in js/config.js.'; return; }
    if (!R.getToken()) { msg.textContent = 'Save a GitHub token first.'; $('token-box').open = true; return; }

    var file = editing ? editing.file : R.slugify(c.recipe.title) + '.yaml';
    var path = R.cfg.folder + '/' + file;
    var contentsUrl = R.repoPath() + '/contents/' + R.cfg.folder + '/' + encodeURIComponent(file);
    saving = true;
    $('save').disabled = true;
    msg.textContent = 'Saving…';

    var check = editing
      ? Promise.resolve()
      : R.api(contentsUrl + '?ref=' + encodeURIComponent(R.cfg.branch)).then(function (res) {
          if (res.ok) throw new Error('A recipe named ' + path + ' already exists. Change the name, or open that recipe and tap Edit.');
          if (res.status !== 404) throw new Error('GitHub returned ' + res.status + ' checking for ' + path + '.');
        });

    check
      .then(function () {
        var body = {
          message: (editing ? 'Update recipe: ' : 'Add recipe: ') + c.recipe.title,
          content: R.toBase64(toYaml(c.recipe)),
          branch: R.cfg.branch
        };
        if (editing) body.sha = editing.sha;
        return R.api(contentsUrl, { method: 'PUT', body: body });
      })
      .then(function (res) {
        if (res.status === 401) throw new Error('GitHub rejected the token. It may have expired. Make a new one and save it below.');
        if (res.status === 403 || res.status === 404) throw new Error('The token can’t write to ' + R.cfg.owner + '/' + R.cfg.repo + '. It needs Contents: Read and write on this repo.');
        if (res.status === 409) throw new Error('This recipe changed on GitHub since you opened it. Reload the page and make your edit again.');
        if (res.status === 422) throw new Error('GitHub refused the file (422). It may already exist.');
        if (!res.ok) throw new Error('GitHub returned ' + res.status + ' saving the recipe.');
        return res.json();
      })
      .then(function (data) {
        var id = file.replace(/\.ya?ml$/i, '');
        if (editing && data && data.content) editing.sha = data.content.sha;
        msg.textContent = '';
        msg.appendChild(document.createTextNode('Saved. '));
        msg.appendChild(el('a', { href: 'recipe.html?r=' + encodeURIComponent(id), text: 'Open ' + c.recipe.title }));
        if (!editing) {
          $('save').hidden = true;
          $('back').hidden = true;
          msg.appendChild(document.createTextNode(' · '));
          msg.appendChild(el('a', { href: 'add.html', text: 'Add another' }));
        }
      })
      .catch(function (e) { msg.textContent = e.message; })
      .then(function () { saving = false; $('save').disabled = false; });
  });

  $('add-ingredient').addEventListener('click', function () { addIngredient().querySelector('input').focus(); });
  $('add-step').addEventListener('click', function () { addStep().querySelector('textarea').focus(); });

  // ---------- start ----------
  function fill(r) {
    $('title').value = r.title || '';
    $('type').value = r.type === 'drink' || r.type === 'dessert' ? r.type : 'food';
    $('servings').value = r.servings || 1;
    $('tags').value = (r.tags || []).join(', ');
    renderTagPicks();
    (r.ingredients || []).forEach(function (i) { addIngredient(i); });
    (r.steps || []).forEach(function (s) { addStep(s); });
    addIngredient();
    addStep();
  }

  var editFile = new URLSearchParams(location.search).get('edit');
  if (editFile && /^[a-z0-9-]+\.ya?ml$/i.test(editFile)) {
    $('heading').textContent = 'Edit recipe';
    document.title = 'Edit recipe';
    $('edit-hint').hidden = false;
    $('next').hidden = true;
    $('form-msg').textContent = 'Loading…';
    R.loadForEdit(editFile).then(function (res) {
      editing = { file: editFile, sha: res.sha };
      fill(res.recipe);
      $('save').textContent = 'Save changes to GitHub';
      show(0);
    }).catch(function (e) {
      $('form-msg').textContent = e.message;
    });
  } else {
    addIngredient(); addIngredient(); addIngredient();
    addStep(); addStep();
    show(0);
  }
})();
