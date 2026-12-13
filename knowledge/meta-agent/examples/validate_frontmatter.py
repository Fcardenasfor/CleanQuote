"""Validate agent and skill front matter. Run: python3 validate_frontmatter.py <repo-root>"""
import sys, pathlib, yaml
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
skills = {p.parent.name for p in root.glob(".claude/skills/*/SKILL.md")}
errors = []
def fm(path):
    text = path.read_text()
    if not text.startswith("---\n"): raise ValueError("no front matter")
    return yaml.safe_load(text.split("---", 2)[1])
for p in root.glob(".claude/skills/*/SKILL.md"):
    d = fm(p)
    if not d.get("description"): errors.append(f"{p}: missing description")
    if d.get("disable-model-invocation"): errors.append(f"{p}: cannot be preloaded into subagents")
for p in root.glob(".claude/agents/*.md"):
    d = fm(p)
    for f in ("name", "description"):
        if not d.get(f): errors.append(f"{p}: missing {f}")
    if ":" in str(d.get("name", "")): errors.append(f"{p}: ':' not allowed in name")
    for s in d.get("skills", []) or []:
        if s not in skills: errors.append(f"{p}: unknown skill {s}")
    if not (root / "knowledge" / d["name"]).is_dir(): errors.append(f"{p}: no knowledge/{d['name']}/")
print("\n".join(errors) or f"OK: {len(list(root.glob('.claude/agents/*.md')))} agents, {len(skills)} skills")
sys.exit(1 if errors else 0)
