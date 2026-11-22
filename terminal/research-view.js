// Experimental inspection of unverified local research contracts; no action path.
export function renderResearchEnvelope(e,summary,container){
 const x=e.payload;summary.textContent=`GENESIS INTELLIGENCE · EXPERIMENTAL CONTRACT INSPECTION · ${e.kind} · tenant ${e.tenant} · UNVERIFIED SOURCE · NOT LIVE TRADING ADVICE`;
 container.replaceChildren();const line=text=>{const p=document.createElement('p');p.textContent=text;container.append(p);};
 line(`Envelope ${e.id} · source ${e.producer_sha} · payload ${e.payload_sha256}. Schema/hash validity is not independent source or custody verification.`);
 if(x.schema==='EvidenceRecord/1'){line(`Reported observation: ${x.statement}`);line(`Source ${x.source_ref} · event ${x.event_ms} ms UTC · observed ${x.observed_ms} ms UTC · ${x.data_scope} · ${x.quality.join(', ')}`);}
 if(x.schema==='Hypothesis/1'){line(`Unapproved hypothesis: ${x.claim}`);line(`Competing explanation: ${x.competing_explanation}`);line(`Falsifier: ${x.falsifier}`);line(`Null: ${x.null}`);line(`Unknowns: ${x.unknowns.join('; ')}. Contradictions: ${x.contradictions.join('; ')||'none reported'}`);line(`Proposed template: ${x.candidate_template}; evidence refs ${x.prior_evidence.map(r=>r.evidence_id).join(', ')}. Registration/evaluation NOT VERIFIED.`);}
 if(x.schema==='ModelCall/1')line(`Reported model receipt: ${x.status}; is_mock=${x.is_mock}; ${x.abstain_reason}. Prompt/output tokens ${x.usage.prompt_tokens??'NOT MEASURED'}/${x.usage.output_tokens??'NOT MEASURED'}. A local file cannot prove inference authenticity.`);
 if(x.schema==='LegacyProjection/1')line(`Opaque preserved legacy ${x.legacy_schema} · original bytes SHA256 ${x.legacy_sha256} · ${x.trust}. Owning legacy validator is still required before active consumption; no rights effect.`);
 line('Memory change: NOT APPROVED · reasoning improvement: NOT MEASURED · model-weight learning: NOT MEASURED. No genuine model inference is demonstrated by these contract fixtures.');
 line('Forbidden: protected evaluator labels/keys, unlicensed training, live trading and unauthorized external actions. This view has no broker, model or registry-write controls.');
}
