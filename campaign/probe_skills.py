"""I01: offline, bounded skill *discoverability* proof; not evidence Codex ran.

The only behavior here is reading four relevant skill Markdown files and checking
against the already source-pinned manifest. Never execute skill examples.
"""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT=Path(__file__).resolve().parents[1]
NAMES=("agent-architecture","harness-engineering","ml4t-agent-tool-contracts","ml4t-registry-system")
NAME=re.compile(r"(?m)^name:\s*([a-zA-Z0-9_-]+)\s*$")

class SkillProbeError(ValueError): pass

def inspect_skills(root=ROOT):
    manifest=json.loads((root/"docs/oracle-codex-skills-manifest.json").read_text(encoding="utf-8"))
    declared=set(manifest["skills"])
    if manifest["skill_count"]!=16 or len(declared)!=16 or manifest["source_file_count"]!=55:
        raise SkillProbeError("INVALID_IMPORT_MANIFEST")
    allowed={f["path"]:f["git_blob_sha1"] for f in manifest["files"]}
    records=[]
    for name in NAMES:
        path=".agents/skills/"+name+"/SKILL.md"
        file=root/path
        if name not in declared or path not in allowed or file.is_symlink() or not file.is_file():
            raise SkillProbeError("SKILL_MISSING:"+name)
        data=file.read_bytes()
        blob=hashlib.sha1(b"blob "+str(len(data)).encode("ascii")+b"\0"+data).hexdigest()
        if blob!=allowed[path]:
            raise SkillProbeError("SKILL_SHA_MISMATCH:"+name)
        text=data.decode("utf-8")
        frontmatter=text.split("---",2)[1] if text.startswith("---") else ""
        match=NAME.search(frontmatter)
        if not match or match.group(1)!=name:
            raise SkillProbeError("SKILL_FRONTMATTER_INVALID:"+name)
        records.append({"skill":name,"path":path,"sha256":hashlib.sha256(data).hexdigest(),"bytes_read":len(data)})
    charter=(root/"AGENTS.md").read_text(encoding="utf-8")
    if "Oracle Lab Codex skills" not in charter:
        raise SkillProbeError("MISSING_AGENT_SKILL_ROUTING")
    return {"schema":"I01StaticSkillDiscovery/1","source_commit":manifest["source_commit"],
            "selected_skill_count":len(records),"skill_reads":records,
            "proof_scope":"OFFLINE_REPO_FILE_READ_ONLY",
            "codex_model_actually_followed_skills":False,
            "model_learning_or_trading_improvement":"NOT_MEASURED",
            "bundled_setup_scripts_executed":False}

def main():
    result=inspect_skills()
    target=ROOT/"artifacts/i01-static-skills.json"
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(result,sort_keys=True,indent=2)+"\n",encoding="utf-8")
    print("I01_STATIC_SKILL_DISCOVERY_OK",len(result["skill_reads"]),"files",
          "actual_Codex_usage=NOT_MEASURED")
if __name__=="__main__":
    try: main()
    except (OSError,KeyError,ValueError,UnicodeError) as exc:
        print("SKILL_DISCOVERY_DENIED",exc,file=sys.stderr)
        sys.exit(1)
