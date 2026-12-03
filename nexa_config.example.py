"""Copy this file to nexa_config.py and edit it to configure Axis locally.

Configuration never appears in the app. nexa_config.py is excluded from Git
and shared packages; environment variables can override its model, keys, and vault.
"""

LOCAL_MODEL = "gemma3:1b"
OLLAMA_URL = "http://127.0.0.1:11434"

GROQ_API_KEY = ""
GEMINI_API_KEY = ""
CLAUDE_API_KEY = ""

# First available provider wins; failures fall through to the next, then local AI.
ONLINE_BRAIN_ORDER = ("groq", "gemini", "claude")

# Optional Obsidian vault. With memory enabled, ALL AI replies use local Ollama.
# Create/open this folder in Obsidian; notes are read from its Memories subfolder.
OBSIDIAN_VAULT = ""  # e.g. r"C:\Users\you\Axis Memory"

# Use "small" for English + Filipino/Taglish, or "small.en" for English only.
WHISPER_ACCURATE_MODEL = "small.en"

# False enables natural short commands; anyone nearby can wake Axis and speak.
# True checks every request against the saved voice and may reject short commands.
OWNER_VOICE_REQUIRED = True
