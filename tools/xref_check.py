#!/usr/bin/env python3
"""InvitationHub cross-reference check (task T-038 e).

Read-only. Python 3.12, standard library only. Run from the repository root:

    python tools/xref_check.py

Checks (all on by default; each can be switched off with a flag):

  1. paths    Repository paths cited in Markdown files exist.
  2. ids      Cited IDs exist where their family is defined (FR, NFR, WL, LT, BR,
              UJ, SC, OD, L-n, C-n, R-n, T, ADR files and ADR amendment headings).
  3. api      Endpoint paths cited outside the endpoint catalogue exist in it.
  4. schema   DATA_MODEL catalogue <-> Prisma models; MODULE_SPECS ownership index
              and ERD use only catalogued tables; enum names and values cited in the
              endpoint catalogue and DATA_MODEL exist in the Prisma enums.
  5. numbers  NFR IDs cited next to a number that differs from the NFR target
              (heuristic, reported as CHECK = check by hand, never as an error).

Severities: ERROR (a definite broken reference; makes the exit code 1),
WARN (probably wrong, or a reference in a removal context; look at it),
CHECK (heuristic; check by hand), INFO (for the record).

Exit code: 1 if any ERROR finding remains after the allowlist, else 0.
The allowlist is tools/xref_allowlist.txt (format described in that file).
"""
from __future__ import annotations

import argparse
import fnmatch
import os
import posixpath
import re
import subprocess
import sys
from dataclasses import dataclass, field
from urllib.parse import unquote

# --------------------------------------------------------------------------
# Repository layout (canonical files; see TASK_REGISTRY T-038 and C-9)
# --------------------------------------------------------------------------
FR_FILE = "docs/product/FUNCTIONAL_REQUIREMENTS.md"
NFR_FILE = "docs/product/NON_FUNCTIONAL_REQUIREMENTS.md"
BR_FILE = "docs/product/BUSINESS_RULES.md"
UJ_FILE = "docs/product/USER_JOURNEYS.md"
SC_FILE = "docs/security/SECURITY_CONTROLS.md"
OWNER_FILE = "docs/orchestration/OWNER_DECISIONS.md"
TASK_FILE = "docs/orchestration/TASK_REGISTRY.md"
BIBLE_FILE = "MASTER_BUILD_BIBLE.md"
ADR_DIR = "docs/decisions"
CATALOGUE_FILE = "docs/api/ENDPOINT_CATALOGUE_R1.md"
DATA_MODEL_FILE = "docs/database/DATA_MODEL.md"
PRISMA_FILE = "docs/database/schema.draft.prisma"
MODULE_SPECS_FILE = "docs/backend/MODULE_SPECS.md"
ERD_FILE = "docs/database/ERD.md"
DEFAULT_ALLOWLIST = "tools/xref_allowlist.txt"

# Historical records legitimately cite withdrawn items. They are excluded from
# the ID, API and number checks (not from the path check).
HISTORICAL_FILES = (
    "docs/orchestration/AGENT_COMMUNICATION_LOG.md",
    "docs/orchestration/ARCHITECTURE_REVIEW.md",
    "docs/orchestration/T-029_DECISION_DIGEST.md",
    "PROJECT_SCOPE_AUDIT.md",
    "docs/discovery/*",
)

# Future code folders: cited paths under them are not expected to exist yet.
FUTURE_CODE_ROOTS = ("apps/", "packages/", "infra/", "tests/", ".github/")

# Directories never scanned for Markdown and never listed as repository files.
SKIP_DIRS = {".git", "node_modules", "__pycache__"}
# Directories listed for existence but not scanned (tool and agent folders).
NO_SCAN_DIRS = (".claude/", ".opencode/")

CHECK_ORDER = ["allowlist", "paths", "ids", "api", "schema", "numbers"]
CHECK_TITLES = {
    "allowlist": "0. Allowlist file",
    "paths": "1. Cited file paths",
    "ids": "2. IDs",
    "api": "3. API paths",
    "schema": "4. Tables and enums",
    "numbers": "5. Numbers (heuristic: check by hand)",
}
SEVERITIES = ["ERROR", "WARN", "CHECK", "INFO"]

# Words that mark a line as talking about something removed or withdrawn. A
# missing ID or endpoint on such a line is reported as WARN instead of ERROR.
REMOVAL_CONTEXT = re.compile(
    r"(?i)\b(removed|remove|withdrawn|withdraw|superseded|supersedes|deleted|dropped|"
    r"retired|renamed|replaced|replaces|former|formerly|no longer|not offered|obsolete)\b"
)

HTTP_METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE")


# --------------------------------------------------------------------------
# Data structures
# --------------------------------------------------------------------------
@dataclass
class Finding:
    check: str
    severity: str
    file: str
    line: int
    subject: str
    message: str
    allowlisted_by: str = ""

    def sort_key(self):
        return (
            CHECK_ORDER.index(self.check),
            SEVERITIES.index(self.severity),
            self.file,
            self.line,
            self.subject,
            self.message,
        )


@dataclass
class AllowEntry:
    line_no: int
    check: str
    path_glob: str
    regex: re.Pattern
    raw: str
    reason: str
    used: int = 0


@dataclass
class Repo:
    root: str
    files: set = field(default_factory=set)  # every file, posix relative path
    dirs: set = field(default_factory=set)
    md_files: list = field(default_factory=list)  # scanned Markdown files, sorted
    _cache: dict = field(default_factory=dict)

    def lines(self, rel: str) -> list[str]:
        if rel not in self._cache:
            path = os.path.join(self.root, *rel.split("/"))
            try:
                with open(path, encoding="utf-8", errors="replace") as fh:
                    self._cache[rel] = fh.read().split("\n")
            except OSError:
                self._cache[rel] = []
        return self._cache[rel]

    def exists(self, rel: str) -> bool:
        return rel in self.files or rel in self.dirs or rel == ""


def git_file_list(root: str) -> list[str] | None:
    """Files git knows about: tracked plus untracked-but-not-ignored, as posix
    relative paths. Returns None when `root` is not a git work tree or git is
    not available (the caller then walks the disk).

    Why git and not the disk: git-ignored folders in the repo root (the game
    folders, see Bible assumption A-4) hold Markdown files that are not part of
    this project and made the count differ between checkouts. A new file that is
    not yet added still counts, so the check works before a commit."""
    try:
        out = subprocess.run(
            ["git", "-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            capture_output=True,
            check=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    names = [n for n in out.decode("utf-8", errors="replace").split("\0") if n]
    # A tracked file deleted from disk but not yet staged is not a file any more.
    return sorted({n for n in names if os.path.isfile(os.path.join(root, *n.split("/")))})


def load_repo(root: str) -> Repo:
    repo = Repo(root=root)
    listed = git_file_list(root)
    if listed is not None:
        for rel in listed:
            parts = rel.split("/")
            if any(p in SKIP_DIRS for p in parts[:-1]) or rel.startswith(".claude/worktrees/"):
                continue
            repo.files.add(rel)
            for i in range(1, len(parts)):
                repo.dirs.add("/".join(parts[:i]))
            if parts[-1].lower().endswith(".md") and not rel.startswith(NO_SCAN_DIRS):
                repo.md_files.append(rel)
        repo.md_files.sort()
        return repo
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root).replace(os.sep, "/")
        rel_dir = "" if rel_dir == "." else rel_dir
        # Never descend into nested worktrees or skipped folders.
        dirnames[:] = sorted(
            d
            for d in dirnames
            if d not in SKIP_DIRS and not (rel_dir == ".claude" and d == "worktrees")
        )
        if rel_dir:
            repo.dirs.add(rel_dir)
        for name in sorted(filenames):
            rel = f"{rel_dir}/{name}" if rel_dir else name
            repo.files.add(rel)
            if name.lower().endswith(".md") and not rel.startswith(NO_SCAN_DIRS):
                repo.md_files.append(rel)
    repo.md_files.sort()
    return repo


def is_historical(rel: str) -> bool:
    return any(fnmatch.fnmatchcase(rel, pat) for pat in HISTORICAL_FILES)


def split_cells(line: str) -> list[str]:
    """Split a Markdown table row on unescaped pipes."""
    s = line.strip()
    if not s.startswith("|"):
        return []
    parts = re.split(r"(?<!\\)\|", s)
    if parts and parts[0].strip() == "":
        parts = parts[1:]
    if parts and parts[-1].strip() == "":
        parts = parts[:-1]
    return [p.strip() for p in parts]


def is_separator_row(cells: list[str]) -> bool:
    return bool(cells) and all(re.fullmatch(r":?-{3,}:?", c) for c in cells)


def strip_strike(text: str) -> str:
    return re.sub(r"~~.*?~~", " ", text)


# --------------------------------------------------------------------------
# Allowlist
# --------------------------------------------------------------------------
def load_allowlist(repo: Repo, rel: str, findings: list[Finding]) -> list[AllowEntry]:
    entries: list[AllowEntry] = []
    if not repo.exists(rel) or rel not in repo.files:
        findings.append(Finding("allowlist", "INFO", rel, 0, rel, "allowlist file not found; no exceptions applied"))
        return entries
    for no, raw in enumerate(repo.lines(rel), 1):
        text = raw.strip()
        if not text or text.startswith("#"):
            continue
        if " #" not in text:
            findings.append(Finding("allowlist", "WARN", rel, no, text, "entry has no '# reason' comment; ignored"))
            continue
        body, reason = text.split(" #", 1)
        reason = reason.strip()
        parts = body.split(None, 2)
        if len(parts) != 3 or not reason:
            findings.append(Finding("allowlist", "WARN", rel, no, text,
                                    "entry must be '<check> <file-glob> <regex>  # reason'; ignored"))
            continue
        check, glob, rx = parts
        if check != "*" and check not in CHECK_ORDER:
            findings.append(Finding("allowlist", "WARN", rel, no, text, f"unknown check '{check}'; ignored"))
            continue
        try:
            pattern = re.compile(rx.strip())
        except re.error as exc:
            findings.append(Finding("allowlist", "WARN", rel, no, text, f"bad regex ({exc}); ignored"))
            continue
        entries.append(AllowEntry(no, check, glob, pattern, text, reason))
    return entries


def apply_allowlist(findings: list[Finding], entries: list[AllowEntry]) -> None:
    for f in findings:
        if f.check == "allowlist":
            continue
        for e in entries:
            if e.check not in ("*", f.check):
                continue
            if not fnmatch.fnmatchcase(f.file, e.path_glob):
                continue
            if e.regex.search(f.subject):
                f.allowlisted_by = f"line {e.line_no}"
                e.used += 1
                break


# --------------------------------------------------------------------------
# Check 1: cited file paths
# --------------------------------------------------------------------------
ROOTED_PATH_RE = re.compile(
    r"(?<![\w./\\-])((?:docs|tools|apps|packages|infra|tests|\.github)/[^\s`'\"()\[\]|,;§#<>]*)"
)
MD_LINK_RE = re.compile(r"\[[^\]]*\]\(\s*([^)\s]+)(?:\s+\"[^\"]*\")?\s*\)")
BACKTICK_FILE_RE = re.compile(r"`([\w./-]+\.(?:md|prisma|sql))`")
BARE_DOC_RE = re.compile(r"(?<![\w./\\-])([A-Z][A-Z0-9_]+(?:_[A-Z0-9]+)*\.md)\b")


def planned_documents(repo: Repo) -> set[str]:
    """Paths in the 'Planned documents' table of the task registry."""
    planned: set[str] = set()
    in_section = False
    for raw in repo.lines(TASK_FILE):
        if raw.startswith("## "):
            in_section = raw.lower().startswith("## planned documents")
            continue
        if in_section:
            cells = split_cells(raw)
            if cells and not is_separator_row(cells):
                m = re.search(r"`([^`]+)`", cells[0])
                if m:
                    planned.add(m.group(1).strip())
    return planned


def clean_path_token(tok: str) -> str:
    tok = tok.strip()
    tok = tok.split("#", 1)[0]
    while tok and tok[-1] in ".:,;)]'\"":
        tok = tok[:-1]
    return tok


def path_exists_or_glob(repo: Repo, rel: str) -> bool:
    rel = rel.rstrip("/")
    if "*" in rel or "?" in rel:
        base = rel.split("*", 1)[0].split("?", 1)[0].rstrip("/")
        base = base.rsplit("/", 1)[0] if not base.endswith("/") and "/" in base and not repo.exists(base) else base
        return repo.exists(base)
    return repo.exists(rel)


def has_placeholder(tok: str) -> bool:
    """Templates and ranges such as {slug}, <name>, T-004..T-006 are not literal paths."""
    return any(ch in tok for ch in "{}<>…") or ".." in tok.replace("../", "")


def check_paths(repo: Repo, out: list[Finding]) -> None:
    planned = planned_documents(repo)
    planned_names = {p.rsplit("/", 1)[-1] for p in planned}
    basenames: dict[str, list[str]] = {}
    for f in repo.files:
        basenames.setdefault(f.rsplit("/", 1)[-1], []).append(f)
    lower_files = {f.lower(): f for f in repo.files}

    def excluded(rel: str) -> bool:
        return rel in planned or rel.startswith(FUTURE_CODE_ROOTS)

    for rel in repo.md_files:
        if is_historical(rel):
            continue  # historical records cite files of the out-of-scope code and earlier layouts
        here = posixpath.dirname(rel)
        for no, raw in enumerate(repo.lines(rel), 1):
            seen: set[str] = set()
            # (a) repository-rooted paths: docs/..., tools/..., apps/... and so on.
            for m in ROOTED_PATH_RE.finditer(raw):
                tok = clean_path_token(m.group(1))
                if not tok or tok in seen or has_placeholder(tok):
                    continue
                in_backticks = raw[m.start() - 1:m.start()] == "`"
                last = tok.rsplit("/", 1)[-1]
                if not in_backticks and not tok.endswith("/") and "." not in last:
                    continue  # prose such as "patch = docs/fix", not a cited path
                seen.add(tok)
                if excluded(tok) or excluded(tok.rstrip("/") + "/"):
                    continue
                if path_exists_or_glob(repo, tok):
                    continue
                hit = lower_files.get(tok.lower())
                if hit:
                    out.append(Finding("paths", "WARN", rel, no, tok, f"`{tok}` differs in letter case from `{hit}`"))
                else:
                    out.append(Finding("paths", "ERROR", rel, no, tok, f"cited path `{tok}` does not exist"))
            # (b) Markdown links, resolved relative to the citing file.
            for m in MD_LINK_RE.finditer(raw):
                target = m.group(1).strip("<>")
                if re.match(r"(?i)^(https?:|mailto:|#|tel:)", target):
                    continue
                target = unquote(clean_path_token(target))
                if not target or has_placeholder(target):
                    continue
                resolved = posixpath.normpath(posixpath.join(here, target)) if not target.startswith("/") \
                    else target.lstrip("/")
                if resolved in seen:
                    continue
                seen.add(resolved)
                if resolved.startswith("../"):
                    out.append(Finding("paths", "ERROR", rel, no, target, f"link `{target}` points outside the repository"))
                    continue
                if excluded(resolved) or repo.exists(resolved):
                    continue
                out.append(Finding("paths", "ERROR", rel, no, target,
                                   f"link target `{target}` does not exist (resolved to `{resolved}`)"))
            # (c) backticked file names and relative paths, and bare UPPER_CASE.md names.
            cands = [m.group(1) for m in BACKTICK_FILE_RE.finditer(raw)]
            cands += [m.group(1) for m in BARE_DOC_RE.finditer(raw)]
            for tok in cands:
                tok = clean_path_token(tok)
                if not tok or has_placeholder(tok) or tok in seen:
                    continue
                if ROOTED_PATH_RE.fullmatch(tok):
                    continue  # handled in (a)
                seen.add(tok)
                name = tok.rsplit("/", 1)[-1]
                if name in planned_names or excluded(tok):
                    continue
                rel_res = posixpath.normpath(posixpath.join(here, tok))
                if repo.exists(rel_res) or repo.exists(tok):
                    continue
                if "/" not in tok and name in basenames:
                    continue
                if "/" in tok and any(f.endswith("/" + tok) for f in repo.files):
                    continue
                out.append(Finding("paths", "WARN", rel, no, tok,
                                   f"file name `{tok}` matches no file in the repository"))


# --------------------------------------------------------------------------
# Check 2: IDs
# --------------------------------------------------------------------------
ID_RE = re.compile(
    r"(?<![\w-])(?P<id>(?P<prefix>NFR-[A-Z]{2}-|FR-[A-Z]{2,5}-|WL-|LT-|BR-|UJ-|SC-|OD-|ADR-|L-|C-|R-|T-)"
    r"(?P<num>\d+)(?P<suf>[a-z]?))(?![\w])"
)
AMEND_RE = re.compile(
    r"(?<![\w-])ADR-(?P<adr>\d{3})\s+(?:"
    r"Amendments?\s+(?P<long>\d+(?:\s*(?:-|–|and|&)\s*\d+)*)"
    r"|A(?P<short>\d+(?:\s*(?:[-–/]\s*A?\d+|,\s*A\d+))*)"
    r")(?![\w])"
)

FAMILY_LABEL = {
    "FR": FR_FILE, "NFR": NFR_FILE, "WL": NFR_FILE, "LT": NFR_FILE, "BR": BR_FILE,
    "UJ": UJ_FILE, "SC": SC_FILE, "OD": OWNER_FILE, "L": OWNER_FILE, "C": OWNER_FILE,
    "R": OWNER_FILE, "T": TASK_FILE, "ADR": ADR_DIR,
}


def family_of(prefix: str) -> str:
    if prefix.startswith("NFR-"):
        return "NFR"
    if prefix.startswith("FR-"):
        return "FR"
    return prefix[:-1]


def valid_shape(fam: str, num: str, suf: str) -> bool:
    """Shape filter that keeps the short prefixes to their unambiguous meaning."""
    if fam in ("L",):
        return not num.startswith("0")  # L-01.. in BLOCKERS is another scheme
    if fam == "C":
        return not num.startswith("0") and suf == ""
    if fam == "R":
        # Owner rules are R-1..R-4; R-01.. (proposals) and R-10.. (risks) are other schemes.
        return len(num) == 1 and num != "0" and suf == ""
    if fam in ("T", "ADR"):
        return len(num) == 3 and suf == ""
    if fam == "OD":
        return len(num) == 2
    return suf == ""


def first_cell_ids(repo: Repo, rel: str, pattern: str) -> dict[str, int]:
    """IDs that open a table row (first cell) in a defining file -> line."""
    found: dict[str, int] = {}
    rx = re.compile(r"^(?:~~)?\s*\**\s*(" + pattern + r")(?![\w])")
    for no, raw in enumerate(repo.lines(rel), 1):
        cells = split_cells(raw)
        if not cells:
            continue
        m = rx.match(cells[0])
        if m:
            found.setdefault(m.group(1), no)
    return found


def build_definitions(repo: Repo) -> tuple[dict[str, set[str]], dict[str, set[int]], set[str]]:
    defs: dict[str, set[str]] = {}
    defs["FR"] = set(first_cell_ids(repo, FR_FILE, r"FR-[A-Z]{2,5}-\d+[a-z]?"))
    nfr_rows = first_cell_ids(repo, NFR_FILE, r"(?:NFR-[A-Z]{2}|WL)-\d+")
    defs["NFR"] = {i for i in nfr_rows if i.startswith("NFR-")}
    defs["WL"] = {i for i in nfr_rows if i.startswith("WL-")}
    defs["LT"] = set()
    for raw in repo.lines(NFR_FILE):
        defs["LT"].update(re.findall(r"(?<![\w-])(LT-\d{2})(?![\w])", raw))
    defs["BR"] = set(first_cell_ids(repo, BR_FILE, r"BR-\d+"))
    defs["UJ"] = set()
    for raw in repo.lines(UJ_FILE):
        m = re.match(r"^#{1,6}\s+(UJ-\d+)\b", raw)
        if m:
            defs["UJ"].add(m.group(1))
    defs["SC"] = set(first_cell_ids(repo, SC_FILE, r"SC-\d+"))
    owner = first_cell_ids(repo, OWNER_FILE, r"(?:OD-\d+[a-z]?|L-\d+[a-z]?|C-\d+|R-\d+)")
    defs["OD"] = {i for i in owner if i.startswith("OD-")}
    defs["L"] = {i for i in owner if i.startswith("L-")}
    defs["C"] = {i for i in owner if i.startswith("C-")}
    defs["R"] = {i for i in owner if i.startswith("R-")}
    bible_od = set(first_cell_ids(repo, BIBLE_FILE, r"OD-\d+[a-z]?"))
    od_only_in_bible = bible_od - defs["OD"]
    defs["OD"] |= bible_od
    defs["T"] = set(first_cell_ids(repo, TASK_FILE, r"T-\d{3}"))
    defs["ADR"] = set()
    amendments: dict[str, set[int]] = {}
    for f in sorted(repo.files):
        m = re.fullmatch(re.escape(ADR_DIR) + r"/(ADR-(\d{3}))-[^/]+\.md", f)
        if not m:
            continue
        defs["ADR"].add(m.group(1))
        nums = amendments.setdefault(m.group(2), set())
        for raw in repo.lines(f):
            am = re.match(r"^#{2,6}\s+Amendment\s+(\d+)\b", raw)
            if am:
                nums.add(int(am.group(1)))
    return defs, amendments, od_only_in_bible


def expand_citation(text: str, m: re.Match) -> list[str]:
    """The cited ID plus IDs given by short continuations: '..05', '/05/06', ', -07'."""
    prefix, num, suf = m.group("prefix"), m.group("num"), m.group("suf")
    fam = family_of(prefix)
    ids = [m.group("id")]
    rest = text[m.end():]
    width = len(num)
    rng = re.match(r"\.\.(?:" + re.escape(prefix) + r")?(\d+)([a-z]?)(?![\w])", rest)
    if rng and not rest.startswith(".." + prefix) and fam not in ("L", "C", "R"):
        end = rng.group(1)
        if len(end) < width:
            end = end.zfill(width)
        ids.append(prefix + end + rng.group(2))
    if suf == "" and fam not in ("L", "C", "R"):
        sl = re.match(r"(?:/\d{%d}(?![\w]))+" % width, rest)
        if sl:
            ids += [prefix + d for d in re.findall(r"/(\d{%d})" % width, sl.group(0))]
    if fam in ("FR", "NFR"):
        dl = re.match(r"(?:\s*,\s*(?:and\s+)?-\d{2}(?![\w])|\s+and\s+-\d{2}(?![\w]))+", rest)
        if dl:
            ids += [prefix + d for d in re.findall(r"-(\d{2})", dl.group(0))]
    return ids


def check_ids(repo: Repo, out: list[Finding]) -> None:
    defs, amendments, od_only_in_bible = build_definitions(repo)
    for fam, label in sorted(FAMILY_LABEL.items()):
        if not defs.get(fam):
            out.append(Finding("ids", "ERROR", label, 0, fam,
                               f"no {fam} IDs found in {label}; the defining file's format may have changed"))
    for od in sorted(od_only_in_bible):
        out.append(Finding("ids", "INFO", OWNER_FILE, 0, od,
                           f"{od} is defined only in the decision table of {BIBLE_FILE}, not in {OWNER_FILE}"))
    for rel in repo.md_files:
        if is_historical(rel) or rel.startswith("tools/"):
            continue
        for no, raw in enumerate(repo.lines(rel), 1):
            text = strip_strike(raw)
            removal = bool(REMOVAL_CONTEXT.search(text))
            seen: set[str] = set()
            for m in ID_RE.finditer(text):
                fam = family_of(m.group("prefix"))
                if not valid_shape(fam, m.group("num"), m.group("suf")):
                    continue
                nxt = text[m.end():m.end() + 2]
                if len(nxt) == 2 and nxt[0] == "-" and nxt[1].isalnum():
                    continue  # part of a longer token such as a file name (T-004-backend...)
                for cid in expand_citation(text, m):
                    if cid in seen:
                        continue
                    seen.add(cid)
                    if cid in defs.get(fam, set()):
                        continue
                    sev = "WARN" if removal else "ERROR"
                    where = FAMILY_LABEL[fam]
                    what = "no such file in" if fam == "ADR" else "not defined in"
                    note = " (line talks about a removal or withdrawal)" if removal else ""
                    out.append(Finding("ids", sev, rel, no, cid, f"{cid} is {what} {where}{note}"))
            for m in AMEND_RE.finditer(text):
                adr = m.group("adr")
                if f"ADR-{adr}" not in defs["ADR"]:
                    continue  # the missing ADR itself is reported above
                spec = m.group("long") or m.group("short")
                nums = [int(n) for n in re.findall(r"\d+", spec)]
                for n in nums:
                    key = f"ADR-{adr} Amendment {n}"
                    if key in seen:
                        continue
                    seen.add(key)
                    if n in amendments.get(adr, set()):
                        continue
                    sev = "WARN" if removal else "ERROR"
                    out.append(Finding("ids", sev, rel, no, key,
                                       f"{key} has no 'Amendment {n}' heading in the ADR-{adr} file"))


# --------------------------------------------------------------------------
# Check 3: API paths
# --------------------------------------------------------------------------
METHOD_ALT = "|".join(HTTP_METHODS)
METHOD_CELL_RE = re.compile(r"^(?:%s)(?:\s*/\s*(?:%s))*$" % (METHOD_ALT, METHOD_ALT))
# A path is a run of '{...}' groups (which may hold '|' or ',' alternatives) and plain characters.
_PATH_BODY = r"(?:\{[^}\s]*\}|[^\s`|,;()\"'{])+"
CITED_METHOD_PATH_RE = re.compile(r"\b(?:%s)\s+`?((?:https?://[\w.-]+)?/%s)" % (METHOD_ALT, _PATH_BODY))
CITED_V1_PATH_RE = re.compile(r"(?<![\w/.-])((?:https?://[\w.-]+)?/(?:api/)?v1/%s)" % _PATH_BODY)
# Web routes on the guest host (OD-11a, ADR-002 Amendment 4), not API endpoints: /{event-slug}/{token}
# and the short alias /i/{token}. After normalisation they start with a parameter or with /i/{}.
WEB_ROUTE_RE = re.compile(r"^/(?:\{\}|i/\{\})(?:/|$)")


def normalise_api_path(p: str) -> str:
    p = re.sub(r"^https?://[^/]+", "", p.strip())
    p = p.split("?", 1)[0].split("#", 1)[0]
    p = re.sub(r"^/api(?=/)", "", p)
    p = re.sub(r"^/v1(?=/|$)", "", p)
    p = re.sub(r"\{[^}]*\}", "{}", p)
    p = re.sub(r"<[^>]*>", "{}", p)
    p = re.sub(r"(?<=/):[A-Za-z_]\w*", "{}", p)
    p = re.sub(r"/+", "/", p)
    if len(p) > 1:
        p = p.rstrip("/")
    return p


def catalogue_paths(repo: Repo) -> set[str]:
    paths: set[str] = set()
    for raw in repo.lines(CATALOGUE_FILE):
        cells = split_cells(raw)
        if len(cells) < 2 or not METHOD_CELL_RE.match(cells[0]):
            continue
        frags = re.findall(r"`([^`]+)`", cells[1])
        if not frags:
            continue
        base = normalise_api_path(frags[0])
        paths.add(base)
        top = base.split("/")[1] if base.count("/") >= 1 else ""
        for frag in frags[1:]:
            fn = normalise_api_path(frag)
            if fn.startswith("/{"):
                paths.add(base + fn)
            elif top and fn.split("/")[1:2] == [top]:
                paths.add(fn)
            else:
                paths.add(base + fn)  # child
                paths.add(posixpath.dirname(base).rstrip("/") + fn)  # sibling
    return paths


def path_matches(cited: str, catalogue: set[str]) -> bool:
    if cited in catalogue:
        return True
    cs = cited.split("/")
    for c in catalogue:
        ks = c.split("/")
        if len(ks) < len(cs):
            continue
        ok = all(k == s or (k == "{}" and s != "") for k, s in zip(ks, cs))
        if ok:
            # exact length match, or the cited path is a prefix of a catalogued one
            return True
    return False


def check_api(repo: Repo, out: list[Finding]) -> None:
    catalogue = catalogue_paths(repo)
    if not catalogue:
        out.append(Finding("api", "ERROR", CATALOGUE_FILE, 0, "catalogue",
                           "no endpoint rows found in the catalogue; its table format may have changed"))
        return
    for rel in repo.md_files:
        if rel == CATALOGUE_FILE or is_historical(rel) or rel.startswith("tools/"):
            continue
        for no, raw in enumerate(repo.lines(rel), 1):
            text = strip_strike(raw)
            removal = bool(REMOVAL_CONTEXT.search(text))
            seen: set[str] = set()
            toks = [m.group(1) for m in CITED_METHOD_PATH_RE.finditer(text)]
            toks += [m.group(1) for m in CITED_V1_PATH_RE.finditer(text)]
            for tok in toks:
                tok = clean_path_token(tok)
                if not tok or "*" in tok or "..." in tok or "…" in tok:
                    continue
                norm = normalise_api_path(tok)
                if norm in ("", "/") or norm in seen or WEB_ROUTE_RE.match(norm):
                    continue
                seen.add(norm)
                if path_matches(norm, catalogue):
                    continue
                sev = "WARN" if removal else "ERROR"
                note = " (line talks about a removal)" if removal else ""
                out.append(Finding("api", sev, rel, no, norm,
                                   f"endpoint `{tok}` (normalised `{norm}`) is not in {CATALOGUE_FILE}{note}"))


# --------------------------------------------------------------------------
# Check 4: tables and enums
# --------------------------------------------------------------------------
@dataclass
class PrismaModel:
    name: str
    table: str
    line: int
    fields: dict = field(default_factory=dict)  # column name -> (field name, type)


def parse_prisma(repo: Repo) -> tuple[dict[str, PrismaModel], dict[str, list[str]], dict[str, int]]:
    models: dict[str, PrismaModel] = {}
    enums: dict[str, list[str]] = {}
    enum_lines: dict[str, int] = {}
    kind = name = None
    current: PrismaModel | None = None
    for no, raw in enumerate(repo.lines(PRISMA_FILE), 1):
        line = raw.split("//", 1)[0].rstrip()
        if kind is None:
            m = re.match(r"^\s*(model|enum)\s+(\w+)\s*\{", line)
            if m:
                kind, name = m.group(1), m.group(2)
                if kind == "model":
                    current = PrismaModel(name, name, no)
                else:
                    enums[name] = []
                    enum_lines[name] = no
            continue
        if re.match(r"^\s*\}", line):
            if kind == "model" and current is not None:
                models[current.name] = current
            kind = name = None
            current = None
            continue
        if kind == "enum":
            m = re.match(r"^\s*([A-Za-z_]\w*)", line)
            if m and not line.strip().startswith("@@"):
                enums[name].append(m.group(1))
        else:
            mm = re.search(r'@@map\(\s*"([^"]+)"\s*\)', line)
            if mm:
                current.table = mm.group(1)
                continue
            fm = re.match(r"^\s+(\w+)\s+(\w+)(\[\])?\??(.*)$", line)
            if fm and not line.strip().startswith("@@"):
                fname, ftype, rest = fm.group(1), fm.group(2), fm.group(4)
                col = re.search(r'@map\(\s*"([^"]+)"\s*\)', rest)
                colname = col.group(1) if col else re.sub(r"(?<!^)([A-Z])", r"_\1", fname).lower()
                current.fields[colname] = (fname, ftype)
                current.fields.setdefault(fname, (fname, ftype))
    return models, enums, enum_lines


@dataclass
class CatalogueRow:
    tables: list
    line: int
    purpose: str
    columns: str
    technical: bool = False  # listed "outside the counted catalogue": raw-SQL tables with no Prisma model


def parse_data_model(repo: Repo) -> list[CatalogueRow]:
    rows: list[CatalogueRow] = []
    in_table = False
    technical = False       # inside the table of technical tables (raw SQL, no Prisma model)
    next_technical = False  # the paragraph just read announced that table
    for no, raw in enumerate(repo.lines(DATA_MODEL_FILE), 1):
        cells = split_cells(raw)
        if not cells:
            in_table = False
            technical = False
            if "outside the counted catalogue" in raw.lower():
                next_technical = True
            continue
        if cells[0].lower() == "table":
            in_table = True
            technical, next_technical = next_technical, False
            continue
        if not in_table or is_separator_row(cells):
            continue
        first = strip_strike(cells[0])
        names = re.findall(r"`([a-z][a-z0-9_]*)`", first)
        if not names:
            continue
        rows.append(CatalogueRow(names, no, cells[1] if len(cells) > 1 else "", cells[2] if len(cells) > 2 else "",
                                 technical))
    return rows


def table_glob_match(pattern: str, tables: set[str]) -> bool:
    if "*" in pattern:
        return any(fnmatch.fnmatchcase(t, pattern) for t in tables)
    return pattern in tables


def split_top_level(s: str, marked: bool = False):
    """Split on commas and semicolons that are not inside parentheses.

    With marked=True each part comes back as (text, after_semicolon). Text after a ';' is usually a
    note ("(A, B; C was removed, L-29)"), not a value, so the caller can tell the two apart."""
    parts, depth, cur, after_semi = [], 0, [], False
    for ch in s:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        if ch in ",;" and depth == 0:
            parts.append(("".join(cur).strip(), after_semi))
            cur = []
            if ch == ";":
                after_semi = True
        else:
            cur.append(ch)
    parts.append(("".join(cur).strip(), after_semi))
    return parts if marked else [p for p, _ in parts]


# Upper-case words in a column's parentheses that are key markers or SQL, not enum values.
KEY_MARKERS = {"UK", "PK", "FK", "NULL", "NOT", "UNIQUE", "CHECK", "SQL", "RLS", "SD", "GIN", "TTL"}


def column_value_lists(columns: str):
    """Yield (column, [VALUES]) for '`col` (A, B, C)' patterns in a key-columns cell."""
    for m in re.finditer(r"`([a-z][a-z0-9_]*)`(?:\s+[a-z0-9\[\]]+)?\s*\(", columns):
        start = m.end()
        depth, i = 1, start
        while i < len(columns) and depth:
            if columns[i] == "(":
                depth += 1
            elif columns[i] == ")":
                depth -= 1
            i += 1
        inner = columns[start:i - 1]
        values = []
        for item, after_semi in split_top_level(inner, marked=True):
            if after_semi and re.search(r"[a-z]{2,}", item):
                continue  # prose after a ';' is a note ("; COMMENT removed with photo comments"), not a value
            first = item.split()[0] if item.split() else ""
            if re.fullmatch(r"[A-Z][A-Z0-9_]*", first) and len(first) > 1 and first not in KEY_MARKERS:
                values.append(first)
        if len(values) >= 1:
            yield m.group(1), values


def check_schema(repo: Repo, out: list[Finding]) -> None:
    models, enums, enum_lines = parse_prisma(repo)
    rows = parse_data_model(repo)
    if not models:
        out.append(Finding("schema", "ERROR", PRISMA_FILE, 0, "prisma", "no Prisma models found"))
    if not rows:
        out.append(Finding("schema", "ERROR", DATA_MODEL_FILE, 0, "catalogue", "no catalogue rows found"))
    if not models or not rows:
        return
    catalogue: dict[str, int] = {}
    better_auth: set[str] = set()
    for r in rows:
        for t in r.tables:
            catalogue.setdefault(t, r.line)
            # Better Auth tables: the auth_* tables of the row that says Better Auth generates them.
            if t.startswith("auth_") and "better auth" in r.purpose.lower():
                better_auth.add(t)
    by_table = {m.table: m for m in models.values()}
    model_names = set(models)

    # 4a. catalogue <-> Prisma. Technical tables (raw SQL, listed "outside the counted catalogue") have no model.
    technical_tables = {t for r in rows if r.technical for t in r.tables}
    for t, line in sorted(catalogue.items()):
        if t in better_auth or t in technical_tables:
            continue
        if t not in by_table and t not in model_names:
            out.append(Finding("schema", "ERROR", DATA_MODEL_FILE, line, t,
                               f"catalogued table `{t}` has no Prisma model (@@map or model name)"))
    for m in sorted(models.values(), key=lambda x: x.line):
        if m.table not in catalogue:
            out.append(Finding("schema", "ERROR", PRISMA_FILE, m.line, m.table,
                               f"Prisma model `{m.name}` (table `{m.table}`) is not in the {DATA_MODEL_FILE} catalogue"))
    out.append(Finding("schema", "INFO", DATA_MODEL_FILE, 0, "counts",
                       f"{len(catalogue) - len(technical_tables)} catalogued tables ({len(better_auth)} Better Auth: "
                       f"{', '.join(sorted(better_auth)) or 'none'}); {len(technical_tables)} technical tables outside "
                       f"the count ({', '.join(sorted(technical_tables)) or 'none'}); "
                       f"{len(models)} Prisma models; {len(enums)} Prisma enums"))
    tables = set(catalogue)

    # 4b. MODULE_SPECS ownership index and ERD
    in_index = False
    for no, raw in enumerate(repo.lines(MODULE_SPECS_FILE), 1):
        if raw.startswith("#"):
            in_index = "table ownership index" in raw.lower()
            continue
        if not in_index:
            continue
        cells = split_cells(raw)
        if len(cells) < 2 or is_separator_row(cells) or cells[0].lower() == "module":
            continue
        for name in re.findall(r"`([a-z*][a-z0-9_*]*)`", cells[1]):
            if not table_glob_match(name, tables):
                out.append(Finding("schema", "ERROR", MODULE_SPECS_FILE, no, name,
                                   f"ownership index ({cells[0]}) names `{name}`, which is not a catalogued table"))
    in_erd = False
    for no, raw in enumerate(repo.lines(ERD_FILE), 1):
        s = raw.strip()
        if s.startswith("```"):
            in_erd = s.startswith("```mermaid")
            continue
        if not in_erd or s == "erDiagram":
            continue
        names = []
        rm = re.match(r"^([A-Z][A-Z0-9_]*)\s+[|}o.\-]{2,}[|{o.\-]*\s+([A-Z][A-Z0-9_]*)\s*:", s)
        if rm:
            names = [rm.group(1), rm.group(2)]
        else:
            am = re.match(r"^([A-Z][A-Z0-9_]*)\s*\{", s)
            if am:
                names = [am.group(1)]
        for n in names:
            t = n.lower()
            if t not in tables:
                out.append(Finding("schema", "ERROR", ERD_FILE, no, t,
                                   f"ERD entity `{n}` is not a catalogued table"))

    # 4c. enum names and values
    enum_value_owner: dict[str, set[str]] = {}
    for e, vals in enums.items():
        for v in vals:
            enum_value_owner.setdefault(v, set()).add(e)

    # DATA_MODEL: '`col` (A, B)' on a table whose Prisma field is an enum.
    for r in rows:
        for t in r.tables:
            model = by_table.get(t) or models.get(t)
            if not model:
                continue
            for col, values in column_value_lists(r.columns):
                fld = model.fields.get(col)
                if not fld or fld[1] not in enums:
                    continue
                missing = [v for v in values if v not in enums[fld[1]]]
                if missing:
                    out.append(Finding("schema", "ERROR", DATA_MODEL_FILE, r.line, f"{t}.{col}",
                                       f"`{t}.{col}` lists {', '.join(missing)}, not in Prisma enum `{fld[1]}` "
                                       f"({', '.join(enums[fld[1]])})"))
            break  # rows naming two tables share one columns cell; check the first

    # Enum names in an explicit enum context, in both files.
    for rel in (CATALOGUE_FILE, DATA_MODEL_FILE):
        for no, raw in enumerate(repo.lines(rel), 1):
            text = strip_strike(raw)
            removal = bool(REMOVAL_CONTEXT.search(text))
            for m in re.finditer(r"`([A-Z][a-z]+(?:[A-Z][a-z0-9]*)+)`", text):
                n = m.group(1)
                if n in enums or n in model_names:
                    continue
                around = text[max(0, m.start() - 12):m.end() + 12].lower()
                explicit = "enum" in around or re.search(r"\|\s*[A-Z][A-Z0-9_]*\s*\(\s*$", text[:m.start()]) \
                    or re.search(r"[A-Z0-9_]\s*\(\s*$", text[:m.start()])
                if explicit:
                    out.append(Finding("schema", "WARN" if removal else "ERROR", rel, no, n,
                                       f"`{n}` is cited as an enum but is not a Prisma enum"))

    # Endpoint catalogue: 'key: A\|B\|C' value lists, optionally followed by (`EnumName`).
    vl_re = re.compile(
        r"(?P<key>\w+)\s*:\s*(?P<vals>[A-Z][A-Z0-9_]*(?:\s*\\?\|\s*[A-Z][A-Z0-9_]*)+)"
        r"(?:\s*\(`(?P<enum>[A-Z]\w+)`\))?"
    )
    for no, raw in enumerate(repo.lines(CATALOGUE_FILE), 1):
        text = strip_strike(raw)
        for m in vl_re.finditer(text):
            vals = [v for v in re.split(r"\s*\\?\|\s*", m.group("vals")) if v]
            ename = m.group("enum")
            if ename:
                if ename not in enums:
                    continue  # reported by the enum-name pass above
                missing = [v for v in vals if v not in enums[ename]]
                if missing:
                    out.append(Finding("schema", "ERROR", CATALOGUE_FILE, no, f"{m.group('key')}:{ename}",
                                       f"`{m.group('key')}` values {', '.join(missing)} are not in Prisma enum "
                                       f"`{ename}` ({', '.join(enums[ename])})"))
                continue
            holders = [e for e, ev in enums.items() if all(v in ev for v in vals)]
            if holders:
                continue
            scores = {e: sum(v in ev for v in vals) for e, ev in enums.items()}
            top = max(scores.values(), default=0)
            if top > 0:
                best = sorted(e for e, s in scores.items() if s == top)
                closest = "; ".join(
                    f"`{e}` lacks {', '.join(v for v in vals if v not in enums[e])}" for e in best[:3])
                more = f" (+{len(best) - 3} more)" if len(best) > 3 else ""
                out.append(Finding("schema", "WARN", CATALOGUE_FILE, no, f"{m.group('key')}:{'|'.join(vals)}",
                                   f"`{m.group('key')}: {'|'.join(vals)}` matches no single Prisma enum; closest: "
                                   f"{closest}{more} (name the enum in the row, or align the values)"))


# --------------------------------------------------------------------------
# Check 5: numbers next to NFR IDs (heuristic)
# --------------------------------------------------------------------------
NUM_RE = re.compile(
    r"(?<![\w.])(?:(?P<lo>\d+(?:\.\d+)?)\s*[-–]\s*)?"
    r"(?P<num>\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(?P<unit>ms|s|sec|min|h|%|KB|MB|GB|px)(?![\w])"
)
UNIT_CLASS = {"ms": ("time", 0.001), "s": ("time", 1.0), "sec": ("time", 1.0), "min": ("time", 60.0),
              "h": ("time", 3600.0), "%": ("pct", 1.0), "KB": ("size", 1.0), "MB": ("size", 1000.0),
              "GB": ("size", 1_000_000.0), "px": ("px", 1.0)}


def numbers_in(text: str) -> list[tuple[str, list[float], str, tuple | None]]:
    """(unit class, equivalent values in base units, text as written, (low, high) for a range or None)."""
    found = []
    for m in NUM_RE.finditer(text):
        unit = m.group("unit")
        try:
            val = float(m.group("num").replace(",", ""))
            lo = float(m.group("lo")) if m.group("lo") else None
        except ValueError:
            continue
        cls, factor = UNIT_CLASS[unit]
        vals = [val * factor]
        if unit in ("MB", "GB"):  # accept binary multiples too
            vals.append(val * (1024.0 if unit == "MB" else 1024.0 ** 2))
        rng = None
        if lo is not None and lo < val:
            vals.append(lo * factor)
            rng = (lo * factor, val * factor)
        found.append((cls, vals, m.group(0), rng))
    return found


def check_numbers(repo: Repo, out: list[Finding]) -> None:
    targets: dict[str, list] = {}
    for raw in repo.lines(NFR_FILE):
        cells = split_cells(raw)
        if not cells:
            continue
        m = re.match(r"^(NFR-[A-Z]{2}-\d+)$", cells[0])
        if not m:
            continue
        nums = numbers_in(" | ".join(cells[1:]))
        if nums:
            targets[m.group(1)] = nums
    nfr_re = re.compile(r"(?<![\w-])(NFR-[A-Z]{2}-\d{2})(?![\w])")
    for rel in repo.md_files:
        if rel == NFR_FILE or is_historical(rel) or rel.startswith("tools/"):
            continue
        for no, raw in enumerate(repo.lines(rel), 1):
            text = strip_strike(raw)
            ids = set(nfr_re.findall(text))
            if len(ids) != 1:
                continue  # numbers cannot be attributed when a line cites several NFRs
            nid = ids.pop()
            if re.search(re.escape(nid) + r"\s*(?:\.\.|/|,\s*-|\s+to\s+(?:NFR-)?[A-Z]{2}-\d)", text):
                continue  # range or list citation ("NFR-AV-01..03", "NFR-AV-01 to AV-03")
            tgt = targets.get(nid)
            if not tgt:
                continue
            target_vals: dict[str, list[float]] = {}
            target_ranges: dict[str, list[tuple]] = {}
            for c, vals, _, rng in tgt:
                target_vals.setdefault(c, []).extend(vals)
                if rng:
                    target_ranges.setdefault(c, []).append(rng)
            odd: list[str] = []
            for cls, vals, shown, _ in numbers_in(text):
                if cls not in target_vals:
                    continue  # a number of a kind the NFR row does not state
                if any(abs(v - t) < 1e-9 for v in vals for t in target_vals[cls]):
                    continue
                if any(lo - 1e-9 <= v <= hi + 1e-9 for v in vals for lo, hi in target_ranges.get(cls, [])):
                    continue  # inside a range the NFR row states (e.g. 6.1-8.3 ms)
                if shown not in odd:
                    odd.append(shown)
            if odd:
                shown_targets = sorted({t[2] for t in tgt})
                # The subject names the ID and the numbers, so an allowlist entry stops matching
                # as soon as the cited number changes.
                out.append(Finding("numbers", "CHECK", rel, no, f"{nid} {', '.join(odd)}",
                                   f"{nid} cited next to {', '.join(odd)}; {NFR_FILE} has {', '.join(shown_targets)}"))


# --------------------------------------------------------------------------
# Report
# --------------------------------------------------------------------------
def report(findings: list[Finding], entries: list[AllowEntry], enabled: list[str], show_allowed: bool) -> int:
    findings.sort(key=Finding.sort_key)
    print("InvitationHub cross-reference check (tools/xref_check.py)")
    print("Severities: ERROR = broken reference (exit 1); WARN = look at it; CHECK = heuristic, check by hand; INFO = for the record")
    for chk in CHECK_ORDER:
        if chk != "allowlist" and chk not in enabled:
            continue
        group = [f for f in findings if f.check == chk and (show_allowed or not f.allowlisted_by)]
        if chk == "allowlist" and not group:
            continue
        print()
        print(f"== {CHECK_TITLES[chk]} ({len(group)} finding{'s' if len(group) != 1 else ''}) ==")
        for f in group:
            loc = f"{f.file}:{f.line}" if f.line else f.file
            tag = f" [allowlisted, {f.allowlisted_by}]" if f.allowlisted_by else ""
            print(f"{f.severity:<5} {loc}  {f.message}{tag}")
    unused = [e for e in entries if e.used == 0]
    if unused:
        print()
        print(f"== Allowlist entries that matched nothing ({len(unused)}) ==")
        for e in unused:
            print(f"INFO  {DEFAULT_ALLOWLIST}:{e.line_no}  {e.raw}")
    print()
    print("== Summary ==")
    print(f"{'check':<10}{'ERROR':>7}{'WARN':>7}{'CHECK':>7}{'INFO':>7}{'allowlisted':>13}")
    totals = {s: 0 for s in SEVERITIES}
    tot_allowed = 0
    for chk in CHECK_ORDER:
        if chk != "allowlist" and chk not in enabled:
            continue
        live = [f for f in findings if f.check == chk and not f.allowlisted_by]
        allowed = sum(1 for f in findings if f.check == chk and f.allowlisted_by)
        counts = {s: sum(1 for f in live if f.severity == s) for s in SEVERITIES}
        if chk == "allowlist" and not live and not allowed:
            continue
        for s in SEVERITIES:
            totals[s] += counts[s]
        tot_allowed += allowed
        print(f"{chk:<10}{counts['ERROR']:>7}{counts['WARN']:>7}{counts['CHECK']:>7}{counts['INFO']:>7}{allowed:>13}")
    print(f"{'total':<10}{totals['ERROR']:>7}{totals['WARN']:>7}{totals['CHECK']:>7}{totals['INFO']:>7}{tot_allowed:>13}")
    result = "FAIL" if totals["ERROR"] else "PASS"
    print(f"Result: {result} ({totals['ERROR']} error{'s' if totals['ERROR'] != 1 else ''})")
    return 1 if totals["ERROR"] else 0


def main(argv: list[str] | None = None) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass
    ap = argparse.ArgumentParser(description="InvitationHub cross-reference check (read-only).")
    ap.add_argument("--root", default=".", help="repository root (default: current directory)")
    ap.add_argument("--allowlist", default=DEFAULT_ALLOWLIST, help="allowlist file, relative to the root")
    ap.add_argument("--no-paths", action="store_true", help="skip check 1 (cited file paths)")
    ap.add_argument("--no-ids", action="store_true", help="skip check 2 (IDs)")
    ap.add_argument("--no-api", action="store_true", help="skip check 3 (API paths)")
    ap.add_argument("--no-schema", action="store_true", help="skip check 4 (tables and enums)")
    ap.add_argument("--no-numbers", action="store_true", help="skip check 5 (numbers next to NFR IDs)")
    ap.add_argument("--show-allowlisted", action="store_true", help="also print findings the allowlist suppressed")
    args = ap.parse_args(argv)

    root = os.path.abspath(args.root)
    if not os.path.isfile(os.path.join(root, BIBLE_FILE)):
        print(f"error: {root} does not look like the repository root ({BIBLE_FILE} not found)", file=sys.stderr)
        return 2
    repo = load_repo(root)
    findings: list[Finding] = []
    entries = load_allowlist(repo, args.allowlist.replace("\\", "/"), findings)

    enabled = []
    for name, off, fn in (("paths", args.no_paths, check_paths), ("ids", args.no_ids, check_ids),
                          ("api", args.no_api, check_api), ("schema", args.no_schema, check_schema),
                          ("numbers", args.no_numbers, check_numbers)):
        if off:
            continue
        enabled.append(name)
        fn(repo, findings)
    apply_allowlist(findings, entries)
    return report(findings, entries, enabled, args.show_allowlisted)


if __name__ == "__main__":
    sys.exit(main())
