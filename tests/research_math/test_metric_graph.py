"""Prove 88-node founder dependency map cannot create or conceal missing inputs."""
from copy import deepcopy
import unittest

from research_math.metric_graph import (
    GRAPH_PATH, GraphError, ancestry, load_graph, teachable_slice, validate_graph,
)


class MetricDependencyGraphTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.graph=load_graph()

    def test_all_nodes_compile_acyclic(self):
        result=validate_graph(self.graph)
        self.assertEqual(len(result["ordered_ids"]),len(self.graph["nodes"]))
        self.assertEqual(self.graph["node_count"],len(result["ordered_ids"]))

    def test_all_canonical_notion_roots_present(self):
        roots={x["id"] for x in self.graph["nodes"]}
        self.assertTrue({"R_pct","N_trades","Sharpe","Sortino","MDD","Calmar",
                         "PF","E","slippage","Turnover","LE_A","LE_B"}.issubset(roots))

    def test_equity_success_reaches_only_equity_primitives(self):
        leaves=ancestry(self.graph,"target_5pct")["primitive_leaves"]
        self.assertEqual(leaves,["V_end","V_start"])
        self.assertNotIn("p_win",leaves)

    def test_profit_factor_depends_on_closed_pnl(self):
        leaves=ancestry(self.graph,"PF")["primitive_leaves"]
        self.assertEqual(leaves,["trade_net_pnl"])

    def test_sharpe_includes_riskfree_daily_equity(self):
        leaves=ancestry(self.graph,"Sharpe")["primitive_leaves"]
        self.assertEqual(leaves,["R_f","daily_equity"])

    def test_sortino_includes_target_not_riskfree(self):
        leaves=ancestry(self.graph,"Sortino")["primitive_leaves"]
        self.assertEqual(leaves,["R_target","daily_equity"])

    def test_mdd_uses_time_ordered_equity(self):
        self.assertIn("V_t",ancestry(self.graph,"MDD")["primitive_leaves"])

    def test_turnover_has_fill_price_quantity_and_equity(self):
        leaves=ancestry(self.graph,"Turnover")["primitive_leaves"]
        for name in ("P_fill","fill_quantity","V_start","V_end"):
            self.assertIn(name,leaves)

    def test_learning_claim_requires_outside_custody_and_model_call(self):
        leaves=ancestry(self.graph,"T_real_genesis_learning")["primitive_leaves"]
        self.assertTrue({"model_call_receipt","model_sha","memory_revision",
                         "change_receipt","M_pre","M_post"}.issubset(leaves))

    def test_teachable_slice_only_proposal(self):
        plan=teachable_slice(self.graph,"T_net_expectancy")
        self.assertEqual(plan["authority"],"PROPOSAL_ONLY")
        self.assertIn("trade_net_pnl",plan["operational_primitives"])
        self.assertFalse(plan["weights_or_memory_changed"])
        self.assertFalse(plan["holdout_access_allowed"])

    def test_reject_missing_edge(self):
        bad=deepcopy(self.graph)
        node=next(x for x in bad["nodes"] if x["id"]=="PF")
        node["depends_on"].append("NO_SUCH_VARIABLE")
        with self.assertRaisesRegex(GraphError,"MISSING_DEPENDENCY"):
            validate_graph(bad)

    def test_reject_dependency_cycle(self):
        bad=deepcopy(self.graph)
        start=next(x for x in bad["nodes"] if x["id"]=="R_pct")
        start["depends_on"].append("target_5pct")
        with self.assertRaisesRegex(GraphError,"DEPENDENCY_CYCLE"):
            validate_graph(bad)

    def test_reject_primitive_parent(self):
        bad=deepcopy(self.graph)
        node=next(x for x in bad["nodes"] if x["id"]=="V_start")
        node["depends_on"]=["V_end"]
        with self.assertRaisesRegex(GraphError,"PRIMITIVE_HAS_PARENTS"):
            validate_graph(bad)

    def test_reject_duplicate(self):
        bad=deepcopy(self.graph)
        bad["nodes"].append(dict(bad["nodes"][0]))
        bad["node_count"]+=1
        with self.assertRaisesRegex(GraphError,"DUPLICATE"):
            validate_graph(bad)

    def test_reject_unregistered_root(self):
        with self.assertRaisesRegex(GraphError,"UNKNOWN_ROOT"):
            ancestry(self.graph,"fake_profit")

if __name__=="__main__":
    unittest.main()
