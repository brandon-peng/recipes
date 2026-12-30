// Shared helpers: repo settings, GitHub API calls, recipe loading, token storage.
(function () {
  'use strict';

  var cfg = Object.assign({ owner: '', repo: '', branch: 'main', folder: 'recipes' }, window.RECIPE_CONFIG || {});
  var host = location.hostname;
  if ((!cfg.owner || !cfg.repo) && /\.github\.io$/i.test(host)) {
    var owner = host.split('.')[0];
    var first = location.pathname.split('/').filter(Boolean)[0];
    // A first path segment that is a page name means this is a user site (OWNER.github.io)
    var isPage = !first || /\.html?$/i.test(first);
    cfg.owner = cfg.owner || owner;
    cfg.repo = cfg.repo || (isPage ? owner + '.github.io' : first);
  }

  var TOKEN_KEY = 'recipes.githubToken';
  var API = 'https://api.github.com';

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(t) { localStorage.setItem(TOKEN_KEY, t.trim()); }
  function clearToken() { localStorage.removeItem(TOKEN_KEY); }

  function repoReady() { return Boolean(cfg.owner && cfg.repo); }

  function api(path, options) {
    options = options || {};
    var headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    var token = options.auth === false ? '' : getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.body) headers['Content-Type'] = 'application/json';
    return fetch(API + path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: 'no-store'
    });
  }

  function repoPath() {
    return '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo);
  }

  function rawUrl(file) {
    return 'https://raw.githubusercontent.com/' + cfg.owner + '/' + cfg.repo + '/' +
      encodeURIComponent(cfg.branch) + '/' + cfg.folder + '/' + encodeURIComponent(file);
  }

  function parseYaml(text) {
    if (!window.jsyaml) throw new Error('The YAML library did not load. See the README troubleshooting section.');
    return window.jsyaml.load(text, { schema: window.jsyaml.JSON_SCHEMA });
  }

  // List recipe files through the GitHub API (60 calls/hour without a token, 5,000 with one).
  function listRecipeFiles() {
    if (!repoReady()) return Promise.reject(new Error('Set owner and repo in js/config.js.'));
    var url = repoPath() + '/contents/' + cfg.folder + '?ref=' + encodeURIComponent(cfg.branch);
    return api(url).then(function (res) {
      if (res.status === 403 || res.status === 429) throw new Error('GitHub rate limit reached. Try again in a while, or save your token on the Add page.');
      if (res.status === 401 && getToken()) {
        // An expired token shouldn't break reading a public repo: retry without it
        return api(url, { auth: false }).then(function (r2) { if (!r2.ok) throw new Error('GitHub returned ' + r2.status); return r2.json(); });
      }
      if (!res.ok) throw new Error('GitHub returned ' + res.status + ' listing ' + cfg.folder + '/.');
      return res.json();
    }).then(function (items) {
      return items.filter(function (it) { return it.type === 'file' && /\.ya?ml$/i.test(it.name); });
    });
  }

  // Load one recipe. Tries the Pages copy first, then raw GitHub (new files show up
  // there before Pages finishes rebuilding).
  function loadRecipe(file) {
    var local = cfg.folder + '/' + encodeURIComponent(file);
    return fetch(local, { cache: 'no-cache' })
      .then(function (res) { if (res.ok) return res.text(); throw new Error('not on Pages yet'); })
      .catch(function () {
        if (!repoReady()) throw new Error('Recipe not found: ' + file);
        return fetch(rawUrl(file), { cache: 'no-cache' }).then(function (res) {
          if (!res.ok) throw new Error('Recipe not found: ' + file);
          return res.text();
        });
      })
      .then(function (text) {
        var r = parseYaml(text) || {};
        r.file = file;
        r.id = file.replace(/\.ya?ml$/i, '');
        return r;
      });
  }

  var TYPES = { food: 'Food', drink: 'Drink', dessert: 'Dessert' };
  function typeLabel(type) { return Object.prototype.hasOwnProperty.call(TYPES, type) ? TYPES[type] : TYPES.food; }

  function slugify(title) {
    return String(title).toLowerCase()
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'recipe';
  }

  // Base64 that survives non-ASCII text (é, ½, emoji)
  function toBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function fromBase64(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // Read a recipe through the API for editing: returns {recipe, sha}. The sha is
  // what GitHub needs to accept an update to an existing file.
  function loadForEdit(file) {
    if (!repoReady()) return Promise.reject(new Error('Set owner and repo in js/config.js.'));
    var url = repoPath() + '/contents/' + cfg.folder + '/' + encodeURIComponent(file) + '?ref=' + encodeURIComponent(cfg.branch);
    return api(url).then(function (res) {
      return res.status === 401 ? api(url, { auth: false }) : res; // expired token: read without it
    }).then(function (res) {
      if (res.status === 404) throw new Error('Recipe not found: ' + file);
      if (!res.ok) throw new Error('GitHub returned ' + res.status + ' loading ' + file + '.');
      return res.json();
    }).then(function (data) {
      var r = parseYaml(fromBase64(data.content)) || {};
      r.file = file;
      r.id = file.replace(/\.ya?ml$/i, '');
      return { recipe: r, sha: data.sha };
    });
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'class') node.className = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }

  window.Recipes = {
    cfg: cfg,
    repoReady: repoReady,
    api: api,
    repoPath: repoPath,
    getToken: getToken,
    setToken: setToken,
    clearToken: clearToken,
    listRecipeFiles: listRecipeFiles,
    loadRecipe: loadRecipe,
    parseYaml: parseYaml,
    typeLabel: typeLabel,
    slugify: slugify,
    toBase64: toBase64,
    loadForEdit: loadForEdit,
    el: el
  };
})();
