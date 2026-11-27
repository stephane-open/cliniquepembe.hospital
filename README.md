# Clinique Sainte Guérison Mpembe — Site + Backend

## Démarrage

```bash
cd clinique-sainte-guerison
python3 server.py
```

Puis ouvrez **http://localhost:8080**

## Identifiants Admin

- **Identifiant :** `stephaneopen`
- **Mot de passe :** `012345678`

Bouton **Admin** dans la navigation → login → ajouter / supprimer membres et médias.

## Où sont sauvegardés les fichiers ?

| Type | Emplacement |
|------|-------------|
| Photos / vidéos uploadées | `assets/images/uploads/` |
| Liste de l’équipe | `data/team.json` |
| Galerie | `data/gallery.json` |

Les fichiers sont **vraiment écrits sur le disque** (plus de base64 dans le navigateur).

## Structure

```
clinique-sainte-guerison/
├── server.py          ← backend Python (stdlib uniquement)
├── index.html
├── data/
│   ├── team.json
│   └── gallery.json
└── assets/
    ├── css/style.css
    ├── js/main.js
    └── images/
        ├── uploads/   ← fichiers ajoutés via Admin
        └── ...        ← logo, photos d’équipe fixes
```

## API

| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| GET | `/api/team` | non | Liste équipe |
| POST | `/api/team` | token | Ajouter membre (+ photo) |
| DELETE | `/api/team/:id` | token | Supprimer membre |
| GET | `/api/gallery` | non | Liste galerie |
| POST | `/api/gallery` | token | Ajouter photo/vidéo |
| DELETE | `/api/gallery/:id` | token | Supprimer élément |
| POST | `/api/login` | non | `{id, password}` → token |

## Formulaire rendez-vous

Dans `assets/js/main.js`, remplacez :

```js
const FORMSPREE_ID = "VOTRE_FORM_ID";
```

par l’ID de votre formulaire Formspree.

## WhatsApp

Numéro configuré : **+243 812 300 061**  
Bouton flottant + lien dans Contact.

## Photos d’équipe (noms conservés)

Placez dans `assets/images/` :

- `tony-elonge.png`, `nathan-lontaga.jpg`, `leo-mario.jpg`, `anita-deshai.jpg`, `jane-flakis.jpg`
- `hero-clinique.jpeg`, `a-propos-clinique.jpeg`, `soins-et-accompagnement.jpeg`
- `logo-clinique.svg`
