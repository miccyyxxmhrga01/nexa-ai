"""Explicit, editable memories in an Obsidian vault; no plugin or database needed."""
import re
from datetime import datetime
from pathlib import Path
from uuid import uuid4


class ObsidianMemory:
    def __init__(self, vault=""):
        self.vault = Path(vault).expanduser().resolve() if vault else None

    @property
    def enabled(self):
        return self.vault is not None

    def _folder(self):
        if not self.vault.is_dir():
            raise OSError("Memory vault not found. Check OBSIDIAN_VAULT in nexa_config.py.")
        folder = (self.vault / "Memories").resolve()
        if not folder.is_relative_to(self.vault):
            raise OSError("The Memories folder must stay inside your memory vault.")
        return folder

    def profile(self):
        path = self.vault / "About me.md"
        if not path.exists():
            return ""
        if path.is_symlink() or not path.resolve().is_relative_to(self.vault) or path.stat().st_size > 16384:
            raise OSError("The About me note must be a local note under 16 KB.")
        return path.read_text(encoding="utf-8")[:4000]

    @staticmethod
    def address(profile):
        preferred = re.search(r"^Preferred address:[ \t]*(.+)$", profile, re.M | re.I)
        return re.sub(r"[^\w .'-]", "", preferred[1])[:40].strip() if preferred else ""

    @staticmethod
    def fact(question):
        match = re.fullmatch(r"(?:please\s+)?remember\s+(?:that\s+|this\s*:\s*)(.+)", question.strip(), re.I | re.S)
        return match[1].strip() if match else None

    def save(self, fact):
        if not fact or len(fact) > 2000:
            raise ValueError("Please give me one memory under 2,000 characters.")
        folder = self._folder()
        folder.mkdir(exist_ok=True)
        now = datetime.now()
        path = folder / f"{now:%Y-%m-%d %H-%M-%S}-{uuid4().hex}.md"
        partial = path.with_suffix(".tmp")
        try:
            with partial.open("x", encoding="utf-8") as note:
                note.write(f"# Memory\n\nSaved: {now.isoformat(timespec='seconds')}\n\n{fact}\n")
            partial.replace(path)
        finally:
            partial.unlink(missing_ok=True)

    @staticmethod
    def _words(text):
        stop = set("a an the and or is are was were be that this it to of for in on at i me my you your what how do does did can about remember know saved memory memories please".split())
        return set(re.findall(r"[^\W_]+", text.casefold())) - stop

    def recall(self, question):
        folder = self._folder()
        query = self._words(question)
        all_memories = bool(re.fullmatch(r"(?:what (?:do you (?:remember|know) about me|do you remember|have you (?:saved|remembered)(?: about me)?)|(?:list|show|read) (?:me )?(?:my |your |all |saved )*memor(?:y|ies))[.!?]*", question.strip(), re.I))
        matches = []
        # shortcut: keyword lookup for a small personal vault; add semantic search when it misses paraphrases.
        for path in folder.glob("*.md"):
            if path.is_symlink() or not path.resolve().is_relative_to(folder):
                continue
            if path.stat().st_size > 16384:
                continue
            text = path.read_text(encoding="utf-8")
            score = len(query & self._words(text))
            if score or all_memories:
                matches.append((score, path.stat().st_mtime_ns, path.name, text))
        matches.sort(reverse=True)
        return "\n\n".join(f"Note: {name}\n{text[:2200]}" for _, _, name, text in matches[:5])
