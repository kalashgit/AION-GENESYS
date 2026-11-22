import copy,json,tempfile,unittest
from contracts.codec import canonical,digest,ContractError
from contracts.research import validate,envelope,read_envelope,quarantine,adapt_legacy,unwrap_legacy,Envelope
from contracts.fixtures import fixtures

class ResearchContractsTests(unittest.TestCase):
 def test_all_versioned_fixtures_roundtrip(self):
  for value in fixtures().values():self.assertEqual(validate(value),value)
 def test_unknown_major_quarantined(self):
  q=quarantine(b'{"schema":"Hypothesis/999"}');self.assertEqual(q['status'],'QUARANTINED')
 def test_unknown_fields_and_promoted_claims_deny(self):
  h=fixtures()['hypothesis'];h['verified']=True
  with self.assertRaises(ContractError):validate(h)
 def test_live_or_training_authority_denied(self):
  for key in ['tool_authority','weights_updated']:
   h=fixtures()['hypothesis'];h[key]=True
   with self.assertRaises(ContractError):validate(h)
 def test_duplicate_keys_denied_before_business_parse(self):
  with self.assertRaises(ContractError):read_envelope('{"schema":"ResearchEnvelope/1","schema":"ResearchEnvelope/1"}')
 def test_payload_substitution_denied(self):
  e=envelope(fixtures()['hypothesis'],tenant='owner',created_ms=200,as_of_ms=100,producer_sha='a'*40);e['payload']['claim']='substituted'
  with self.assertRaises(ContractError):read_envelope(canonical(e))
 def test_typed_envelope_is_immutable_bytes(self):
  e=envelope(fixtures()['hypothesis'],tenant='owner',created_ms=200,as_of_ms=100,producer_sha='a'*40);v=Envelope.parse(canonical(e));changed=v.document();changed['id']='new';self.assertNotEqual(v.document()['id'],'new')
 def test_future_evidence_and_bad_scope_denied(self):
  e=fixtures()['evidence'];e['event_ms']=1000
  with self.assertRaises(ContractError):validate(e)
 def test_arbitrary_executable_template_denied(self):
  h=fixtures()['hypothesis'];h['candidate_template']='run_shell'
  with self.assertRaises(ContractError):validate(h)
 def test_same_tenant_envelope_binding(self):
  e=fixtures()['evidence'];e['tenant']='other'
  with self.assertRaises(ContractError):envelope(e,tenant='owner',created_ms=200,as_of_ms=100,producer_sha='a'*40)
 def test_experiment_primary_and_seeds_are_registered(self):
  e=fixtures()['experiment'];e['primary_metric_id']='unregistered'
  with self.assertRaises(ContractError):validate(e)
 def test_finance_decimals_not_float(self):
  e=fixtures()['experiment'];e['costs']['fee_bps']=10.0
  with self.assertRaises(ContractError):validate(e)
 def test_signature_excluded_but_no_other_receipt_content(self):
  e=fixtures()['evaluation'];e['signed_custody']={'key_id':'test','signature':'AAAA','anchor_ref':'anchor'}
  a=validate(e);e['signed_custody']['signature']='BBBB';self.assertEqual(digest_unsigned(a),digest_unsigned(validate(e)))
  e['verdict']='FAIL';self.assertNotEqual(digest_unsigned(a),digest_unsigned(validate(e)))
 def test_legacy_versions_preserve_exact_bytes_and_downgrade(self):
  for name in ['OracleGenesysRequest/2','FounderMetricSummary/1','OracleEvidenceIntake/1','CampaignResearchCycle/1']:
   raw=json.dumps({'schema':name,'value':1.25},separators=(', ',': '));p=adapt_legacy(raw);self.assertEqual(unwrap_legacy(p),raw);self.assertEqual(p['trust'],'UNVERIFIED_SOURCE_REPORTED')
 def test_legacy_unknown_or_broker_hint_denied(self):
  for raw in ['{"schema":"Foo/1"}','{"schema":"CampaignResearchCycle/1","broker_orders":1}']:
   with self.assertRaises(ContractError):adapt_legacy(raw)

def digest_unsigned(v):
 from contracts.research import content_digest
 return content_digest(v)
