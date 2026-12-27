"""Import reviewed Wikimedia Commons photographs, never supplier images."""
import argparse, hashlib, html, io, json, re, sys, unicodedata, time
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from PIL import Image, ImageOps

MAX_BYTES = 12_000_000
Image.MAX_IMAGE_PIXELS = 30_000_000
LICENSES = {"Public domain": None, "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
            "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
            "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/"}
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kw):
        return None
opener = build_opener(NoRedirect())

def get(url, host, maximum):
    u = urlsplit(url)
    if u.scheme != "https" or u.netloc != host or u.username or u.password:
        raise ValueError("unapproved host")
    req = Request(url, headers={"User-Agent": "TiptoeTheWorldCatalogue/1.0 (https://tiptoetheworld.com; licensed image import)"})
    with opener.open(req, timeout=25) as response:
        data = response.read(maximum + 1)
    if len(data) > maximum:
        raise ValueError("source exceeds size limit")
    return data

def norm(s):
    return " ".join(re.findall(r"\w+", unicodedata.normalize("NFKC", s).casefold()))
def plain(s):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", s)).split())
def contains(text, term):
    return " " + norm(term) + " " in " " + norm(text) + " "
def validate(candidate, activity):
    if candidate.get("review") != "reviewed-commons-landmark" or candidate.get("id") != activity["id"] or candidate.get("activityUrl") != activity["sourceUrl"]:
        raise ValueError("review or exact activity ID/URL mismatch")
    subject = candidate.get("subject", "")
    if not isinstance(subject, str) or len(norm(subject)) < 6 or len(norm(subject).split()) < 2 or not contains(activity["name"] + " " + activity["description"], subject):
        raise ValueError("named landmark not in activity")
    title = candidate.get("fileTitle", "")
    if not isinstance(title, str) or not re.fullmatch(r"File:[^<>\r\n/\\?#]{1,200}\.(?:jpg|jpeg|png|webp)", title, re.I):
        raise ValueError("invalid Commons file title")
    if candidate.get("country") != activity["country"]:
        raise ValueError("country mismatch")
    if not candidate.get("credit") or not candidate.get("license") in LICENSES:
        raise ValueError("missing reviewed source rights")
    return title

def metadata(title):
    params = dict(action="query", titles=title, prop="imageinfo", iiprop="url|size|mime|sha1|extmetadata", format="json", formatversion="2")
    response = json.loads(get("https://commons.wikimedia.org/w/api.php?" + urlencode(params), "commons.wikimedia.org", 2_000_000))
    page, = response["query"]["pages"]
    if page.get("missing") or page.get("title") != title:
        raise ValueError("file missing or renamed")
    return page["imageinfo"][0]

def authorize(candidate, info):
    md = info["extmetadata"]
    val = lambda name: plain(md.get(name, {}).get("value", ""))
    license = val("LicenseShortName")
    if license not in LICENSES or license != candidate["license"]:
        raise ValueError("unapproved or changed licence")
    if val("Restrictions"):
        raise ValueError("additional image restrictions")
    if license == "Public domain" and val("Copyrighted").lower() != "false":
        raise ValueError("public domain status not confirmed")
    credit = val("Artist")
    if not credit or not contains(credit, candidate["credit"]):
        raise ValueError("author mismatch")
    description = val("ImageDescription")
    if not description or not contains(description + " " + candidate["fileTitle"], candidate["subject"]):
        raise ValueError("Commons description does not match named landmark")
    source = info["descriptionurl"]
    u = urlsplit(source)
    if u.scheme != "https" or u.netloc != "commons.wikimedia.org" or not u.path.startswith("/wiki/File:"):
        raise ValueError("invalid source page")
    if info.get("mime") not in ("image/jpeg", "image/png", "image/webp") or info.get("size", MAX_BYTES+1) > MAX_BYTES:
        raise ValueError("invalid original image type or size")
    return license, candidate["credit"], source

def optimize(data):
    with Image.open(io.BytesIO(data)) as im:
        if im.format not in ("JPEG", "PNG", "WEBP") or getattr(im, "n_frames", 1) != 1:
            raise ValueError("not a static supported image")
        if min(im.size) < 420 or im.width * im.height > 30_000_000:
            raise ValueError("invalid resolution")
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((960, 960), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, format="WEBP", quality=78, method=4)
        if out.tell() > 350_000:
            out = io.BytesIO()
            im.save(out, format="WEBP", quality=65, method=4)
        if out.tell() > 350_000:
            raise ValueError("optimized asset too large")
        return out.getvalue(), im.width, im.height

def process(root, queue, lookup=metadata, download=get, limit=12):
    root = Path(root)
    records = {r["id"]: r for r in json.loads((root/"activity-catalogue.json").read_text(encoding="utf-8-sig"))}
    manifest = root/"activity-photo-manifest.json"
    photos = json.loads(manifest.read_text(encoding="utf-8-sig"))
    if not isinstance(photos, dict) or not isinstance(queue, list):
        raise ValueError("invalid image manifest or queue")
    ids = []
    hashes = {p["sha256"] for p in photos.values()}
    sources = {p["sourceUrl"] for p in photos.values()}
    attempted = set()
    # Rotate unprocessed candidates to avoid a permanently blocked item starving later records.
    eligible = [c for c in queue if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"] in records and c["id"] not in photos]
    offset = (int(time.time()) // 3600 * limit) % max(1, len(eligible))
    for candidate in eligible[offset:] + eligible[:offset]:
        if not isinstance(candidate, dict):
            continue
        id = candidate.get("id")
        if not isinstance(id, str) or not id.isdigit() or id in attempted or id in photos or id not in records:
            continue
        if len(attempted) >= limit:
            break
        attempted.add(id)
        try:
            title = validate(candidate, records[id])
            info = lookup(title)
            license, credit, source = authorize(candidate, info)
            if source in sources:
                raise ValueError("source already used")
            data, w, h = optimize(download(info["url"], "upload.wikimedia.org", MAX_BYTES))
            digest = hashlib.sha256(data).hexdigest()
            if digest in hashes:
                raise ValueError("duplicate image")
            asset = f"images/catalogue/{id}-{digest[:12]}.webp"
            file = root/asset
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(data)
            photos[id] = dict(activityUrl=records[id]["sourceUrl"], sourceUrl=source, credit=credit,
                              license=license, licenseUrl=LICENSES[license], subject=candidate["subject"],
                              path="/"+asset, width=w, height=h, sha256=digest, kind="landmark",
                              changes="Resized and converted to WebP")
            hashes.add(digest); sources.add(source); ids.append(id)
        except Exception as exc:
            print(f"IMAGE_HOLD {id}: {type(exc).__name__}: {str(exc)[:220]}", file=sys.stderr)
    if ids:
        manifest.write_text(json.dumps(photos, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(json.dumps(ids))
    return ids

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root")
    parser.add_argument("queue")
    args = parser.parse_args()
    process(args.root, json.loads(Path(args.queue).read_text(encoding="utf-8-sig")))
