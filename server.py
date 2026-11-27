#!/usr/bin/env python3
"""
Backend simple pour Clinique Sainte Guérison Mpembe.
Compatible Python 3.10+ (sans module cgi, retiré en 3.13).

- Sert les fichiers statiques
- API REST pour équipe + galerie
- Upload de fichiers → Cloudinary (repli local si CLOUDINARY_URL absent)
- Métadonnées JSON → Cloudinary raw (survit aux redémarrages Render)
"""

from __future__ import annotations

import io
import json
import os
import re
import secrets
import urllib.error
import urllib.request
import uuid
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse

import cloudinary
import cloudinary.uploader

# ---------- Config ----------
HOST = "0.0.0.0"
PORT = int(os.environ.get("PORT", 8080))

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "assets" / "images" / "uploads"
DATA_DIR = BASE_DIR / "data"
TEAM_FILE = DATA_DIR / "team.json"
GALLERY_FILE = DATA_DIR / "gallery.json"

ADMIN_ID = os.environ.get("ADMIN_ID", "stephaneopen")
ADMIN_PASS = os.environ.get("ADMIN_PASS", "012345678")
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN") or secrets.token_hex(16)

CLOUDINARY_CONFIGURED = bool(os.environ.get("CLOUDINARY_URL"))
CLOUDINARY_CLOUD_NAME = ""
if CLOUDINARY_CONFIGURED:
    cloudinary.config(secure=True)
    CLOUDINARY_CLOUD_NAME = cloudinary.config().cloud_name or ""

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)

DATA_FOLDER = "cliniquepembe/data"

DEFAULT_TEAM = [
    {"id": "t1", "name": "Tony Elonge", "role": "Fondateur · Spécialité à confirmer",
     "description": "Profil et qualifications à compléter par la clinique.",
     "photo": "assets/images/tony-elonge.png"},
    {"id": "t2", "name": "Nathan Lontaga", "role": "Fonction à confirmer",
     "description": "Profil et qualifications à compléter par la clinique.",
     "photo": "assets/images/nathan-lontaga.jpg"},
    {"id": "t3", "name": "Leo Mario", "role": "Kinésithérapie · Physiothérapie",
     "description": "Informations professionnelles à confirmer.",
     "photo": "assets/images/leo-mario.jpg"},
    {"id": "t4", "name": "Anita Deshai", "role": "Pédiatrie",
     "description": "Informations professionnelles à confirmer.",
     "photo": "assets/images/anita-deshai.jpg"},
    {"id": "t5", "name": "Jane Flakis", "role": "Gynécologie",
     "description": "Informations professionnelles à confirmer.",
     "photo": "assets/images/jane-flakis.jpg"},
]


# ---------- Cloudinary-backed JSON persistence ----------
_SYNCED = set()   # paths already reconciled with Cloudinary since boot


def _data_url(filename: str) -> str | None:
    if not CLOUDINARY_CONFIGURED or not CLOUDINARY_CLOUD_NAME:
        return None
    return f"https://res.cloudinary.com/{CLOUDINARY_CLOUD_NAME}/raw/upload/{DATA_FOLDER}/{filename}"


def _write_local(path: Path, data):
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception as exc:
        print(f"  ↳ save_json local ERREUR: {exc}", flush=True)


def _push_cloudinary(path: Path, data) -> bool:
    if not CLOUDINARY_CONFIGURED:
        return False
    try:
        result = cloudinary.uploader.upload(
            io.BytesIO(json.dumps(data, ensure_ascii=False).encode("utf-8")),
            public_id=f"{DATA_FOLDER}/{path.name}",
            resource_type="raw",
            overwrite=True,
            invalidate=True,
        )
        if result.get("error"):
            print(f"  ↳ save_json Cloudinary REFUSED: {result['error']}", flush=True)
            return False
        print(f"  ↳ save_json Cloudinary OK: {path.name}", flush=True)
        return True
    except Exception as exc:
        print(f"  ↳ save_json Cloudinary EXCEPTION: {exc}", flush=True)
        return False


def load_json(path: Path, default, force_cloudinary: bool = False):
    key = str(path)

    # Fast path: already reconciled with Cloudinary this session → trust local disk
    if not force_cloudinary and key in _SYNCED and path.exists():
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass  # fall through to fresh fetch

    # Fetch from Cloudinary (source of truth across restarts)
    if CLOUDINARY_CONFIGURED:
        url = _data_url(path.name)
        if url:
            try:
                with urllib.request.urlopen(url, timeout=8) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8"))
                        _write_local(path, data)
                        _SYNCED.add(key)
                        return data
            except urllib.error.HTTPError as exc:
                if exc.code != 404:
                    print(f"  ↳ load_json HTTP {exc.code}: {path.name}", flush=True)
            except Exception as exc:
                print(f"  ↳ load_json EXCEPTION: {exc}", flush=True)

    # Local fallback (repo-committed file, or cache written last session)
    if path.exists():
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                _SYNCED.add(key)
                if CLOUDINARY_CONFIGURED:
                    _push_cloudinary(path, data)  # seed Cloudinary on first run
                return data
        except Exception:
            pass

    # Last resort: use default and persist it
    save_json(path, default)
    _SYNCED.add(key)
    return default


def save_json(path: Path, data):
    _write_local(path, data)
    _push_cloudinary(path, data)
    _SYNCED.add(str(path))


# ---------- multipart parser ----------
def secure_name(filename: str) -> str:
    name = Path(filename).name
    name = re.sub(r"[^\w.\-]", "_", name)
    if not name or name.startswith("."):
        name = "file"
    return name


def unique_filename(original: str) -> str:
    stem = Path(secure_name(original)).stem[:40]
    ext = Path(secure_name(original)).suffix.lower() or ".bin"
    return f"{stem}_{uuid.uuid4().hex[:10]}{ext}"


def parse_multipart(body: bytes, content_type: str) -> dict:
    result = {}
    m = re.search(r"boundary=([^;]+)", content_type, re.I)
    if not m:
        return result
    boundary = m.group(1).strip().strip('"')
    delimiter = b"--" + boundary.encode("utf-8")

    for part in body.split(delimiter):
        if not part or part in (b"--", b"--\r\n", b"\r\n", b"--\r\n\r\n"):
            continue
        if part.startswith(b"\r\n"):
            part = part[2:]
        if part.endswith(b"\r\n"):
            part = part[:-2]
        if part.endswith(b"--"):
            part = part[:-2]
            if part.endswith(b"\r\n"):
                part = part[:-2]
        if b"\r\n\r\n" not in part:
            continue
        header_blob, content = part.split(b"\r\n\r\n", 1)
        headers = header_blob.decode("utf-8", errors="replace")
        name_m = re.search(r'name="([^"]+)"', headers, re.I)
        if not name_m:
            continue
        name = name_m.group(1)
        filename_m = re.search(r'filename="([^"]*)"', headers, re.I)
        if filename_m is not None:
            if content.endswith(b"\r\n"):
                content = content[:-2]
            result[name] = {"filename": filename_m.group(1), "data": content}
        else:
            try:
                value = content.decode("utf-8")
            except Exception:
                value = content.decode("latin-1", errors="replace")
            if value.endswith("\r\n"):
                value = value[:-2]
            result[name] = {"value": value}
    return result


# ---------- HTTP handler ----------
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, fmt, *args):
        print(f"[{self.log_date_time_string()}] {fmt % args}", flush=True)

    def _set_headers(self, status=200, content_type="application/json; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token")
        self.end_headers()

    def _json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self._set_headers(status)
        self.wfile.write(body)

    def _error(self, message, status=400):
        self._json({"ok": False, "error": message}, status)

    def _check_admin(self) -> bool:
        return self.headers.get("X-Admin-Token", "") == ADMIN_TOKEN

    def do_OPTIONS(self):
        self._set_headers(204)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/team":
            return self._json({"ok": True, "data": load_json(TEAM_FILE, DEFAULT_TEAM)})
        if path == "/api/gallery":
            return self._json({"ok": True, "data": load_json(GALLERY_FILE, [])})
        if path == "/api/auth/check":
            return self._json({"ok": self._check_admin()})
        if path == "/api/health":
            return self._json({"ok": True, "cloudinary": CLOUDINARY_CONFIGURED, "port": PORT})
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/login":
            return self._handle_login()
        if path == "/api/team":
            if not self._check_admin():
                return self._error("Non autorisé", 401)
            return self._handle_add_team()
        if path == "/api/gallery":
            if not self._check_admin():
                return self._error("Non autorisé", 401)
            return self._handle_add_gallery()
        return self._error("Route inconnue", 404)

    def do_DELETE(self):
        path = urlparse(self.path).path
        if not self._check_admin():
            return self._error("Non autorisé", 401)
        m = re.match(r"^/api/team/([^/]+)$", path)
        if m:
            return self._handle_delete_team(m.group(1))
        m = re.match(r"^/api/gallery/([^/]+)$", path)
        if m:
            return self._handle_delete_gallery(m.group(1))
        return self._error("Route inconnue", 404)

    def _handle_login(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        try:
            data = json.loads(body.decode("utf-8"))
        except Exception:
            return self._error("JSON invalide")
        if data.get("id") == ADMIN_ID and data.get("password") == ADMIN_PASS:
            return self._json({"ok": True, "token": ADMIN_TOKEN})
        return self._error("Identifiant ou mot de passe incorrect", 401)

    def _read_multipart(self):
        content_type = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in content_type:
            return None, "Content-Type multipart/form-data requis"
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        return parse_multipart(body, content_type), None

    def _save_upload(self, field, resource_type: str = "auto") -> str | None:
        if not field or "data" not in field:
            return None
        filename = field.get("filename") or "file.bin"
        raw_bytes = field["data"]
        if not filename or not raw_bytes:
            return None

        dest_name = unique_filename(filename)
        public_id = Path(dest_name).stem

        if CLOUDINARY_CONFIGURED:
            try:
                result = cloudinary.uploader.upload(
                    io.BytesIO(raw_bytes),
                    folder="cliniquepembe/uploads",
                    public_id=public_id,
                    resource_type=resource_type,
                    overwrite=True,
                )
                if result.get("error"):
                    print(f"  ↳ Cloudinary REFUSED: {result['error']}", flush=True)
                    return None
                url = result.get("secure_url")
                if url:
                    print(f"  ↳ Cloudinary OK: {url}", flush=True)
                    return url
                return None
            except Exception as exc:
                print(f"  ↳ Cloudinary EXCEPTION: {exc}", flush=True)
                return None

        # Local fallback
        dest = UPLOAD_DIR / dest_name
        with open(dest, "wb") as f:
            f.write(raw_bytes)
        return f"assets/images/uploads/{dest_name}"

    def _handle_add_team(self):
        form, err = self._read_multipart()
        if err:
            return self._error(err)
        name = (form.get("name") or {}).get("value", "").strip()
        role = (form.get("role") or {}).get("value", "").strip()
        description = (form.get("description") or {}).get("value", "").strip()
        if not name or not role:
            return self._error("Nom et rôle obligatoires")

        photo_path = "assets/images/placeholder-medical.svg"
        if "photo" in form and form["photo"].get("filename"):
            saved = self._save_upload(form["photo"], resource_type="image")
            if saved:
                photo_path = saved

        member = {"id": str(uuid.uuid4()), "name": name, "role": role,
                  "description": description, "photo": photo_path}
        team = load_json(TEAM_FILE, DEFAULT_TEAM)
        team.append(member)
        save_json(TEAM_FILE, team)
        return self._json({"ok": True, "data": member})

    def _handle_add_gallery(self):
        form, err = self._read_multipart()
        if err:
            return self._error(err)
        caption = (form.get("caption") or {}).get("value", "").strip()
        media_type = (form.get("type") or {}).get("value", "image").strip()
        if media_type not in ("image", "video"):
            media_type = "image"
        if not caption:
            return self._error("Légende obligatoire")
        if "media" not in form or not form["media"].get("filename"):
            return self._error("Fichier média obligatoire")

        res_type = "video" if media_type == "video" else "image"
        saved = self._save_upload(form["media"], resource_type=res_type)
        if not saved:
            return self._error("Échec de l'enregistrement du fichier")

        item = {"id": str(uuid.uuid4()), "type": media_type, "caption": caption, "src": saved}
        gallery = load_json(GALLERY_FILE, [])
        gallery.append(item)
        save_json(GALLERY_FILE, gallery)
        return self._json({"ok": True, "data": item})

    def _handle_delete_team(self, item_id: str):
        team = load_json(TEAM_FILE, DEFAULT_TEAM)
        new_team = [m for m in team if m.get("id") != item_id]
        if len(new_team) == len(team):
            return self._error("Membre introuvable", 404)
        for m in team:
            if m.get("id") == item_id:
                self._try_delete_file(m.get("photo"))
                break
        save_json(TEAM_FILE, new_team)
        return self._json({"ok": True})

    def _handle_delete_gallery(self, item_id: str):
        gallery = load_json(GALLERY_FILE, [])
        new_gal = [g for g in gallery if g.get("id") != item_id]
        if len(new_gal) == len(gallery):
            return self._error("Élément introuvable", 404)
        for g in gallery:
            if g.get("id") == item_id:
                self._try_delete_file(g.get("src"))
                break
        save_json(GALLERY_FILE, new_gal)
        return self._json({"ok": True})

    def _try_delete_file(self, rel_path: str | None):
        if not rel_path:
            return
        if "res.cloudinary.com" in rel_path:
            if not CLOUDINARY_CONFIGURED:
                return
            try:
                rtype = "video" if "/video/upload/" in rel_path else "image"
                m = re.search(r"/upload/(?:v\d+/)?(.+?)(?:\.[a-zA-Z0-9]+)?$", rel_path)
                if m:
                    cloudinary.uploader.destroy(m.group(1), resource_type=rtype)
                    print(f"  ↳ Cloudinary destroy: {m.group(1)} ({rtype})", flush=True)
            except Exception as exc:
                print(f"  ↳ Cloudinary destroy ERREUR: {exc}", flush=True)
            return
        if "uploads/" not in rel_path:
            return
        try:
            p = BASE_DIR / rel_path
            if p.is_file() and UPLOAD_DIR.resolve() in p.resolve().parents:
                p.unlink()
        except Exception:
            pass


def main():
    # Force a Cloudinary sync on every boot so the ephemeral local disk
    # gets restored from the remote source of truth.
    load_json(TEAM_FILE, DEFAULT_TEAM, force_cloudinary=True)
    load_json(GALLERY_FILE, [], force_cloudinary=True)

    print("=" * 60, flush=True)
    print("  Clinique Sainte Guérison Mpembe — Backend", flush=True)
    print(f"  http://localhost:{PORT}", flush=True)
    print(f"  Admin ID     : {ADMIN_ID}", flush=True)
    print(f"  Cloudinary   : {'ACTIF' if CLOUDINARY_CONFIGURED else 'LOCAL ONLY'}", flush=True)
    print(f"  JSON data    : Cloudinary ({DATA_FOLDER}) + local cache", flush=True)
    print("=" * 60, flush=True)

    server = HTTPServer((HOST, PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt du serveur.", flush=True)
        server.server_close()


if __name__ == "__main__":
    main()
