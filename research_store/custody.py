"""Reviewed Ed25519 verification, never signing or self-certifying custody."""
import base64,re
from dataclasses import dataclass
from types import MappingProxyType
from contracts.codec import canonical
class CustodyError(ValueError):pass
@dataclass(frozen=True)
class TrustRegistry:
 keys:object
 def __post_init__(self):
  if not isinstance(self.keys,dict) or any(type(k) is not str or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}',k) or type(v) is not bytes or len(v)!=32 for k,v in self.keys.items()):raise CustodyError('REVIEWED_PUBLIC_KEY_REGISTRY_REQUIRED')
  object.__setattr__(self,'keys',MappingProxyType(dict(self.keys)))

def anchor_message(anchor):return b'AION-STORE-ANCHOR/1\0'+canonical({k:v for k,v in anchor.items() if k!='signature'})
def verify_anchor(anchor,trust):
 fields={'schema','store_id','run_id','sequence','head_sha256','issued_ms','key_id','algorithm','signature'}
 if not isinstance(anchor,dict) or set(anchor)!=fields or anchor.get('schema')!='StoreAnchor/1' or anchor.get('algorithm')!='Ed25519':raise CustodyError('ANCHOR_SCHEMA')
 for key in ('store_id','run_id','key_id'):
  if type(anchor[key]) is not str or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}',anchor[key]):raise CustodyError('ANCHOR_SCOPE')
 if type(anchor['sequence']) is not int or not 0<=anchor['sequence']<=9007199254740991 or type(anchor['issued_ms']) is not int or not 0<=anchor['issued_ms']<=253402300799999:raise CustodyError('ANCHOR_SEQUENCE_OR_TIME')
 if type(anchor['head_sha256']) is not str or not re.fullmatch(r'[a-f0-9]{64}',anchor['head_sha256']):raise CustodyError('ANCHOR_HASH')
 if anchor['key_id'] not in trust.keys:raise CustodyError('UNTRUSTED_REVIEWER_KEY')
 try:
  from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
  from cryptography.exceptions import InvalidSignature
  sig=base64.b64decode(anchor['signature'],validate=True)
  if len(sig)!=64 or base64.b64encode(sig).decode()!=anchor['signature']:raise ValueError('signature')
  Ed25519PublicKey.from_public_bytes(trust.keys[anchor['key_id']]).verify(sig,anchor_message(anchor))
 except ImportError as e:raise CustodyError('REVIEWED_CRYPTO_PROVIDER_UNAVAILABLE') from e
 except (ValueError,TypeError,InvalidSignature) as e:raise CustodyError('ANCHOR_SIGNATURE_INVALID') from e
 # Cryptography proves validity under a pinned key, not its independent ownership.
 return {'signature_valid':True,'key_id':anchor['key_id'],'custody':'SAME_HOST','independent':False,'independent_owner_attestation':'NOT_ESTABLISHED'}

def deployment_readiness():
 return {'schema':'CustodyReadiness/1','status':'BLOCKED_EXTERNAL_CUSTODY','classification':'SAME_HOST','reviewer_key':'NOT_CONFIGURED','external_anchor':'NOT_CONFIGURED','production_os_isolation':'NOT_ATTESTED','encrypted_volume':'NOT_ATTESTED','may_advance_I05':False,'signature_hashes_are_independent':False}
