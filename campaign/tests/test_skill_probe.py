"""Adversarial proof: a static Codex skill lookup cannot be used as fake model evidence."""
from __future__ import annotations
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from campaign.probe_skills import ROOT, NAMES, SkillProbeError, inspect_skills

class SkillProbeTests(unittest.TestCase):
    def test_four_pinned_skills_read_and_not_claimed_as_codex_use(self):
        r=inspect_skills()
        self.assertEqual(r["selected_skill_count"],4)
        self.assertFalse(r["codex_model_actually_followed_skills"])
        self.assertEqual(len(set(x["sha256"] for x in r["skill_reads"])),4)
        self.assertTrue(all(x["bytes_read"]>150 for x in r["skill_reads"]))

    def make_copy(self, temp):
        root=Path(temp)
        for rel in ["AGENTS.md","docs/oracle-codex-skills-manifest.json"]+[
            ".agents/skills/"+name+"/SKILL.md" for name in NAMES
        ]:
            file=root/rel
            file.parent.mkdir(parents=True,exist_ok=True)
            file.write_bytes((ROOT/rel).read_bytes())
        return root

    def test_skill_tamper_denied(self):
        with TemporaryDirectory() as tmp:
            root=self.make_copy(tmp)
            p=root/".agents/skills/harness-engineering/SKILL.md"
            p.write_bytes(p.read_bytes()+b"\n# injected unsupported modification\n")
            with self.assertRaisesRegex(SkillProbeError,"SKILL_SHA_MISMATCH"):
                inspect_skills(root)

    def test_missing_skill_denied(self):
        with TemporaryDirectory() as tmp:
            root=self.make_copy(tmp)
            (root/".agents/skills/agent-architecture/SKILL.md").unlink()
            with self.assertRaisesRegex(SkillProbeError,"SKILL_MISSING"):
                inspect_skills(root)

    def test_missing_agent_routing_denied(self):
        with TemporaryDirectory() as tmp:
            root=self.make_copy(tmp)
            (root/"AGENTS.md").write_text("No skill routing available\n",encoding="utf-8")
            with self.assertRaisesRegex(SkillProbeError,"MISSING_AGENT_SKILL_ROUTING"):
                inspect_skills(root)

if __name__=="__main__":
    unittest.main()
