# Clinique Sainte Guérison Mpembe

Fonctionne sur **GitHub Pages** (mode local) et sur **Render** (mode API avec uploads réels).

## Option A — GitHub Pages (simple, sans uploads partagés)

1. Créez un dépôt GitHub et poussez tous les fichiers
2. Settings → Pages → Source : `main` / root
3. Admin fonctionne en localStorage (données sur votre navigateur seulement)

## Option B — Render + GitHub (recommandé pour l’admin partagé)

### 1. Préparer GitHub

1. Créez un compte sur [github.com](https://github.com) si besoin
2. **New repository** → nom : `clinique-sainte-guerison` (Public)
3. Uploadez **tout** le contenu du projet (index.html, server.py, assets/, data/, requirements.txt, render.yaml…)
4. Commit / push

### 2. Créer le service sur Render

1. Allez sur [render.com](https://render.com) → Sign up **with GitHub**
2. Autorisez Render à accéder à vos dépôts
3. **Dashboard → New + → Web Service**
4. Connectez le dépôt `clinique-sainte-guerison`
5. Réglages :
   - **Name** : `clinique-sainte-guerison` (ou autre)
   - **Region** : Oregon (ou le plus proche)
   - **Runtime** : Python 3
   - **Build Command** : *(laissez vide)*
   - **Start Command** : `python server.py`
   - **Instance type** : Free
6. Cliquez **Create Web Service**
7. Attendez le déploiement (2–5 min). L’URL sera du type :  
   `https://clinique-sainte-guerison.onrender.com`

### 3. Tester

1. Ouvrez l’URL Render
2. Cliquez **Admin** → `stephaneopen` / `012345678`
3. Ajoutez un membre ou une photo → elle est enregistrée sur le serveur

### Important — plan gratuit Render

- Le disque est **éphémère** : les fichiers uploadés peuvent disparaître si le service redémarre (après inactivité ~15 min sur le plan free, ou après un redeploy).
- Les métadonnées (`data/team.json`, `data/gallery.json`) aussi.
- Pour un usage sérieux, passez au plan payant avec **Persistent Disk**, ou utilisez un stockage externe (Cloudinary, Supabase).

### Mise à jour du site

Chaque `git push` sur la branche connectée redéploie automatiquement sur Render.

## Admin

- Identifiant : `stephaneopen`
- Mot de passe : `012345678`

## Formulaire rendez-vous

Dans `assets/js/main.js` :
```js
const FORMSPREE_ID = "VOTRE_FORM_ID";
```
Créez l’ID sur [formspree.io](https://formspree.io).

## Fichiers importants

| Fichier | Rôle |
|---------|------|
| `server.py` | Backend Python (uploads + API) |
| `requirements.txt` | Dépendances (vide = stdlib) |
| `render.yaml` | Config Render optionnelle |
| `assets/js/main.js` | Détecte auto API ou localStorage |
| `index.html` | Page du site |
