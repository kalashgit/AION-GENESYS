"""Strict dependency-graph reader for founder's Notion math-to-truth program.

No model execution, no self-promoting metrics and no implicit 'YES' from a
dependency's source path. JSON is a versioned contract, not proof of validity.
"""
from __future__ import annotations

import json
from pathlib import Path

GRAPH_PATH = Path(__file__).with_name("metric_dependency_graph.v1.json")
KINDS = frozenset({"primitive","derived","metric","truth","goal"})
POLARITIES = frozenset({"HIGHER","LOWER","STRICT","EXACT","CONDITIONAL",
                       "HIGHER_CONDITIONAL","LOWER_CONDITIONAL","OBSERVE","CONTEXT"})


class GraphError(ValueError):
    pass


def validate_graph(data: dict):
    if type(data) is not dict or data.get("schema")!="GenesisMetricDependencyGraph/1":
        raise GraphError("REJECTED_GRAPH_SCHEMA")
    nodes=data.get("nodes")
    if type(nodes) is not list or not nodes or len(nodes)>150:
        raise GraphError("REJECTED_GRAPH_SIZE")
    index={}
    allowed={"id","kind","depends_on","formula","polarity","source","genesis_read","unit"}
    for node in nodes:
        if type(node) is not dict or set(node)!=allowed:
            raise GraphError("REJECTED_NODE_FIELDS")
        ident=node.get("id")
        if type(ident) is not str or not ident or len(ident)>80 or ident in index:
            raise GraphError("REJECTED_DUPLICATE_OR_INVALID_ID")
        if node["kind"] not in KINDS or node["polarity"] not in POLARITIES:
            raise GraphError("REJECTED_KIND_OR_POLARITY")
        if type(node["depends_on"]) is not list or any(type(d) is not str for d in node["depends_on"]):
            raise GraphError("REJECTED_DEPENDENCY_LIST")
        for key in ("formula","source","genesis_read","unit"):
            if type(node[key]) is not str or len(node[key])>1000:
                raise GraphError("REJECTED_NODE_TEXT")
        if node["kind"]=="primitive" and node["depends_on"]:
            raise GraphError("REJECTED_PRIMITIVE_HAS_PARENTS")
        index[ident]=node
    state={}
    ordered=[]
    def visit(ident):
        if ident not in index:
            raise GraphError("REJECTED_MISSING_DEPENDENCY")
        phase=state.get(ident,0)
        if phase==1:
            raise GraphError("REJECTED_DEPENDENCY_CYCLE")
        if phase==2:
            return
        state[ident]=1
        for dep in index[ident]["depends_on"]:
            visit(dep)
        state[ident]=2
        ordered.append(ident)
    for ident in index:
        visit(ident)
    roots={"R_pct","N_trades","Sharpe","Sortino","MDD","Calmar","PF","E",
           "slippage","Turnover","LE_A","LE_B","target_5pct",
           "T_real_genesis_learning","T_sealed_worlds","T_no_lookahead"}
    if not roots.issubset(index):
        raise GraphError("REJECTED_MISSING_FOUNDER_METRIC")
    if data.get("node_count")!=len(nodes):
        raise GraphError("REJECTED_NODE_COUNT")
    return {"ordered_ids":ordered,"index":index}


def load_graph(path=GRAPH_PATH):
    text=Path(path).read_text(encoding="utf-8")
    if len(text.encode("utf-8"))>150_000:
        raise GraphError("REJECTED_OVERSIZED_GRAPH")
    data=json.loads(text)
    validate_graph(data)
    return data


def ancestry(graph, root):
    """Return ordered transitive primitive leaves for a specified metric or truth."""
    index=validate_graph(graph)["index"]
    if root not in index:
        raise GraphError("REJECTED_UNKNOWN_ROOT")
    visited=set()
    primitives=set()
    def visit(id_):
        if id_ in visited:
            return
        visited.add(id_)
        node=index[id_]
        if node["kind"]=="primitive":
            primitives.add(id_)
        for parent in node["depends_on"]:
            visit(parent)
    visit(root)
    return {"metric":root,"primitive_leaves":sorted(primitives),
            "all_ancestors":sorted(visited-{root}),
            "polarity":index[root]["polarity"],
            "formula":index[root]["formula"]}


def teachable_slice(graph, root):
    """Compile a PROPOSAL, never an actual changed or trained Genesis model."""
    item=ancestry(graph,root)
    return {"schema":"GenesisTruthLearningSlice/1",
            "metric_or_truth":root,
            "operational_primitives":item["primitive_leaves"],
            "metric_polarity":item["polarity"],
            "hypothesis":"A single registered permitted input change may alter this metric; direction must be tested on identical development worlds",
            "experiment_design":"PREDECLARE_VARIABLE_AND_LOCK_EVERYTHING_ELSE_THEN_RUN_PAIRED_CAUSAL_REPLAY",
            "falsification":"metric does not improve after costs OR breaks risk or chronology invariants",
            "authority":"PROPOSAL_ONLY",
            "model_inference_verified":False,
            "weights_or_memory_changed":False,
            "holdout_access_allowed":False,
            "research_promotion_allowed":False}
