"""T08 Pydantic AI and T10 LangGraph: offline gap tests (no model calls, no network).

Usage: .local/agents-eval/bin/python scripts/evaluate_agent_frameworks.py [out.json]
T08: can a typed output contract reject a reasoning note that cites evidence IDs outside the
supplied set (requirement I02.05)? Uses pydantic_ai TestModel only.
T10: can a checkpointed graph resume a bounded investigation after interruption, and what would
it add beyond the append-only evidence store?
"""
import json
import sys
from importlib.metadata import version

from pydantic import BaseModel, field_validator, ValidationInfo
from pydantic_ai import Agent
from pydantic_ai.models.test import TestModel
from langgraph.graph import END, START, StateGraph
from langgraph.checkpoint.memory import InMemorySaver
from typing import TypedDict

ALLOWED = {"ev-fed-1", "ev-bar-2"}


class InvestigationNote(BaseModel):
    summary: str
    source_ids: list[str]

    @field_validator("source_ids")
    @classmethod
    def cited_sources_exist(cls, value, info: ValidationInfo):
        allowed = (info.context or {}).get("allowed", set())
        if not value or not set(value) <= allowed:
            raise ValueError("note cites evidence outside the supplied set")
        return value


def t08():
    from pydantic_ai.exceptions import UnexpectedModelBehavior
    def agent_for(ids):
        return Agent(TestModel(custom_output_args={"summary": "release preceded the move; attribution abstains", "source_ids": ids}),
                     output_type=InvestigationNote, validation_context={"allowed": ALLOWED})
    result = agent_for(["ev-fed-1"]).run_sync("summarize the supplied evidence")
    rejected_in_run = False
    try:
        agent_for(["ev-invented"]).run_sync("summarize the supplied evidence")
    except UnexpectedModelBehavior:
        rejected_in_run = True
    return {"version": version("pydantic-ai-slim"), "modelCalls": 0, "model": "pydantic_ai.models.test.TestModel (offline)",
            "validNoteAccepted": result.output.source_ids == ["ev-fed-1"], "hallucinatedSourceRejected": rejected_in_run,
            "finding": "The typed output contract enforces I02.05 source-ID grounding inside the agent run (invented IDs exhaust retries and fail). "
                       "The same check is a plain Pydantic or native validator; the framework adds value only once an authorized model step exists.",
            "decision": "NOT_CONNECTED: no authorized model; keep as the candidate contract layer for a future optional reasoning step"}


class State(TypedDict):
    steps: list


def t10():
    def observe(state): return {"steps": state["steps"] + ["observe"]}
    def investigate(state): return {"steps": state["steps"] + ["investigate"]}
    def synthesize(state): return {"steps": state["steps"] + ["synthesize"]}
    graph = StateGraph(State)
    for name, fn in (("observe", observe), ("investigate", investigate), ("synthesize", synthesize)):
        graph.add_node(name, fn)
    graph.add_edge(START, "observe"); graph.add_edge("observe", "investigate"); graph.add_edge("investigate", "synthesize"); graph.add_edge("synthesize", END)
    app = graph.compile(checkpointer=InMemorySaver(), interrupt_after=["investigate"])
    config = {"configurable": {"thread_id": "case-1"}}
    first = app.invoke({"steps": []}, config)
    resumed = app.invoke(None, config)
    return {"version": version("langgraph"), "interruptedAfter": first["steps"], "resumedTo": resumed["steps"],
            "resumeWorks": resumed["steps"] == ["observe", "investigate", "synthesize"],
            "finding": "Checkpointed resume works, but Genesis investigations already resume from the append-only evidence store with lineage, "
                       "leases and as-of reads. A LangGraph checkpointer would be a second state authority, which the constitution forbids (no split authority).",
            "decision": "NOT_ADOPTED: no measured gap beyond the existing state machine; revisit only for a multi-step reasoning workflow the store cannot express"}


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "docs/omega/benchmarks/t08-t10-agent-frameworks.json"
    result = {"T08": t08(), "T10": t10(), "network": "none", "pydantic": version("pydantic")}
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(result, handle, indent=1)
        handle.write("\n")
    print(json.dumps({"T08": {k: result["T08"][k] for k in ("validNoteAccepted", "hallucinatedSourceRejected")}, "T10": {k: result["T10"][k] for k in ("interruptedAfter", "resumedTo", "resumeWorks")}}))
