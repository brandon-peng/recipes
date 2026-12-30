# Recipes

A recipe site for GitHub Pages. Recipes are YAML files in `recipes/`. The homepage lists every recipe with a name search and food/drink/dessert and tag filters. The recipe page scales ingredients and step times to the servings you enter. The + button walks you through adding a recipe (name, ingredients, steps, review) and commits it to this repo through the GitHub API. Each recipe has an Edit button that opens it in the same screens.

Plain HTML, CSS and JavaScript. No build step.

## Files

```
index.html          Recipe list: name search, type and tag filters, + button
recipe.html         One recipe with a servings input (recipe.html?r=beef-stew)
add.html            Add or edit a recipe in 4 screens, then commit the YAML file
css/style.css
js/config.js        Repo owner, name, branch, folder
js/common.js        GitHub API calls, recipe loading, token storage
js/scale.js         Scaling, unit conversion, fractions, step times
js/list.js          List page logic
js/recipe.js        Recipe page logic
js/add.js           Add and edit screens, saving to GitHub
recipes/            One YAML file per recipe
.nojekyll           Tells Pages to serve files as they are
```

## Setup

### 1. Create the repo

1. On GitHub, click **New repository**.
2. Name it (for example `recipes`), set it to **Public**, and create it. Pages is free for public repos.
3. Click **Add file > Upload files** and drag in everything from this folder, keeping the folders.
4. Upload can skip the hidden `.nojekyll` file. If it's missing, click **Add file > Create new file**, name it `.nojekyll`, leave it empty and commit.

### 2. Turn on GitHub Pages

1. In the repo, go to **Settings > Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Pick branch **main** and folder **/ (root)**, then **Save**.
4. After a minute or two the site is at `https://YOUR-USERNAME.github.io/recipes/`.

`js/config.js` can stay blank on GitHub Pages: the site reads the owner and repo from its address. Fill in `owner` and `repo` if you add a custom domain, rename the branch, or test locally.

### 3. Make the token for the Add page

1. Go to GitHub **Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token**.
2. **Token name:** `recipes site`.
3. **Expiration:** pick a date (90 days is a sensible default). You'll make a new one when it runs out.
4. **Resource owner:** your account.
5. **Repository access:** **Only select repositories**, then pick this repo only.
6. **Permissions > Repository permissions > Contents:** **Read and write**. GitHub adds Metadata (read-only) by itself. Leave everything else at No access.
7. Click **Generate token** and copy it. GitHub shows it once.
8. On the site, tap **+**, go through to the **Review** screen, open **GitHub token**, paste it, click **Save**, then **Check access**.

The token is saved only in that browser's local storage. Do this on each device you add recipes from. **Forget token** removes it.

## Adding and editing recipes

1. Tap **+** on any page.
2. **Name:** the recipe name, food, drink or dessert, base servings and tags (comma separated, or tap a common tag to add it).
3. **Ingredients:** one row each with qty, a unit from the dropdown, the ingredient and an optional note. Pick **Other…** in the dropdown to type a unit that isn't listed. Qty takes `2`, `1.5`, `3/4` or `1 1/2`.
4. **Steps:** the text, minutes (blank for untimed steps), how the time scales, and base recipes per batch for batch steps.
5. **Review:** check the recipe, then **Save to GitHub**. Back takes you to any earlier screen.

To change a recipe, open it and tap **Edit recipe**. Renaming it keeps the same file, so links still work. If the file changed on GitHub after you opened it, saving stops and asks you to reload, so nothing gets overwritten.

## Recipe format

```yaml
title: Beef Stew
type: food            # food, drink or dessert
tags: [dinner, slow cook]
servings: 4           # the base serving count
ingredients:
  - {qty: 2, unit: lb, name: beef chuck, note: cut in 1-inch cubes}
steps:
  - {text: Brown the beef in oil, time: 4, scale: batch, per_batch: 1}
  - {text: Simmer covered, time: 90, scale: size}
```

- `qty` can be a number (`0.75`) or a fraction in quotes (`"3/4"`). Leave it out for "to taste" items.
- `time` is in minutes. `scale` is `fixed` (default), `size` or `batch`.
- File names become the recipe address: `recipes/beef-stew.yaml` opens at `recipe.html?r=beef-stew`. Use lowercase letters, numbers and hyphens.

## How scaling works

- **Scale factor** = servings you want ÷ base servings.
- **Ingredients** are multiplied by the factor and shown as kitchen fractions (½, ⅓, ¾, ⅛). At the base serving count they show exactly as written.
- **Units** convert when the result lands on a clean amount in a bigger or smaller unit: 9 tsp becomes 3 tbsp, 16 tbsp becomes 1 cup, ½ of 1 tbsp becomes 1½ tsp, 2 lb ÷ 4 becomes 8 oz, 1000 g becomes 1 kg. If no unit gives a clean amount, the recipe's own unit stays.
- **oz** means fluid ounces in drinks (8 oz = 1 cup, used from 1 cup up) and weight in food (16 oz = 1 lb). For liquids in a food recipe, write `fl oz` or `cup`.
- **Step times:**
  - `fixed`: unchanged.
  - `size`: time × factor^0.67, shown as "about" with a "Check for doneness" note whenever the recipe is scaled. Double the recipe and a 90-minute simmer becomes about 143 minutes.
  - `batch`: same time per batch; batches = ceil(factor ÷ `per_batch`). `per_batch` is how many base recipes fit in one batch, so `1` means the whole base recipe fits at once. The stew at 8 servings browns in 2 batches of 4 minutes.

## Testing locally

Pages serves the site from `https://YOUR-USERNAME.github.io/recipes/`. To try changes first:

1. Set `owner` and `repo` in `js/config.js` (the list page asks GitHub which recipe files exist, so the repo has to be on GitHub).
2. In this folder, run `python -m http.server 8000` and open `http://localhost:8000`.
3. Put `owner` and `repo` back to blank before you push, or leave them filled in. Both work on Pages.

## Troubleshooting

- **"The YAML library did not load":** the page loads js-yaml 4.1.0 from jsDelivr with an integrity hash. If your network blocks jsDelivr or the hash doesn't match, download `https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/dist/js-yaml.min.js` into `js/js-yaml.min.js` and change the `<script>` tag in each page to `<script src="js/js-yaml.min.js"></script>`.
- **"GitHub rate limit reached":** without a token, GitHub allows 60 listing calls an hour from your network. Saving a token on the Add page raises that to 5,000.
- **New recipe 404s on Pages:** Pages takes a minute or two to rebuild after a commit. The recipe page falls back to the raw file on GitHub in the meantime.
- **"GitHub rejected the token":** it expired or was revoked. Make a new one (step 3) and save it.
- **"already exists":** a recipe with the same file name is in the repo. Change the name, or open that recipe and tap Edit recipe.

## Security notes

- **Token in local storage:** any script running on the site's origin can read it. The pages only run their own scripts plus js-yaml (pinned with an integrity hash), a Content Security Policy blocks other scripts, and recipe text is never inserted as HTML. The token can only touch this repo's files and it expires, so the worst case is unwanted commits you can revert with Git.
- **Shared origin:** every Pages site under `YOUR-USERNAME.github.io` shares one origin, so another Pages repo of yours could read this token. Only host your own code there, or give this site a custom domain to separate it.
- **Public repo:** anyone can read the recipes and see your GitHub username. Keep personal details out of notes.
- Don't commit the token or paste it into `config.js`.
